import { useCallback, useDeferredValue, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ExternalLink, Layers, LoaderCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { taskHubTaskUrl } from '../../../../../shared/taskhub/taskhub-types'
import { TaskHubConversationPanel } from './TaskHubConversationPanel'
import type { TaskHubConversationLinks } from '../../../../../shared/taskhub/taskhub-binding'
import {
  openTaskHubWorkflowComposer,
  type TaskHubWorkflowMode
} from '@/lib/taskhub/taskhub-workflow-launch'
import { TaskHubReviewProposalPanel } from './TaskHubReviewProposalPanel'
import { TaskHubPromptSettings } from './TaskHubPromptSettings'
import { TaskHubWorkspaceBindingPanel } from './TaskHubWorkspaceBindingPanel'
import { openTaskHubWorkspace } from '@/lib/taskhub/taskhub-workspace'
import { TaskHubWorkspacePanel } from './TaskHubWorkspacePanel'
import { TaskHubBusinessDetails } from './TaskHubBusinessDetails'
import { TaskHubTimeline } from './TaskHubTimeline'
import { useAllAgentPaneThreads } from '@/components/activity/threads/use-agent-pane-threads'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import { readTaskHubBinding } from '@/lib/taskhub/taskhub-local-state'
import { TaskHubBoard } from './TaskHubBoard'
import { openTaskHubConversation } from './taskhub-conversations'
import { TASKHUB_OTHER_STATUSES } from './taskhub-board-order'
import { taskHubError, taskHubStatus, useTaskHubRead } from './taskhub-resource'

async function readTasks() {
  const api = window.api?.taskHub
  const result = await api?.list()
  if (!api || !result?.ok) {
    return result ?? { ok: false as const, error: 'unsupported' as const }
  }
  const { accountId, tasks, conversationLinks } = result.data
  const oldBindings = tasks.flatMap(({ id }) => {
    if (Object.hasOwn(conversationLinks, id)) {
      return []
    }
    const binding = readTaskHubBinding(accountId, id)
    return binding ? [{ taskId: id, binding }] : []
  })
  if (!oldBindings.length) {
    return result
  }
  const migrated = await api.migrateBindings(accountId, oldBindings.slice(0, 500))
  return migrated.ok
    ? {
        ok: true as const,
        data: { ...result.data, conversationLinks: { ...conversationLinks, ...migrated.data } }
      }
    : migrated
}

function TaskHubLoading(): React.JSX.Element {
  const t = useTranslate()
  return (
    <p role="status" className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin" />
      {t('taskHub.loading', 'Loading TaskHub…')}
    </p>
  )
}

function TaskHubTaskDetail({
  id,
  accountId,
  threads,
  conversations: boardLinks,
  initialWorkflow,
  onBack
}: {
  id: string
  accountId: string
  threads: AgentPaneThread[]
  conversations: TaskHubConversationLinks
  initialWorkflow: TaskHubWorkflowMode | null
  onBack: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const pendingWorkflow = useRef(initialWorkflow)
  const read = useCallback(() => window.api?.taskHub?.detail(id), [id])
  const { result, refresh } = useTaskHubRead(read)
  const task = result?.ok ? result.data : null
  const readTimeline = useCallback(() => window.api?.taskHub?.timeline(id), [id])
  const timeline = useTaskHubRead(readTimeline)
  const readWorkspace = useCallback(
    () => window.api?.taskHub?.workspace({ accountId, taskId: id }),
    [accountId, id]
  )
  const workspace = useTaskHubRead(readWorkspace)
  const conversations = workspace.result?.ok ? workspace.result.data.links : boardLinks
  const binding = conversations.workspace
  const directory = workspace.result?.ok ? workspace.result.data.directory : null
  const openWorkflow = useCallback(
    (mode: TaskHubWorkflowMode) => {
      if (mode === 'review' && conversations.review) {
        openTaskHubConversation(conversations.review, threads)
      } else if (mode === 'plan' && binding) {
        openTaskHubWorkspace(binding)
      } else if (task) {
        openTaskHubWorkflowComposer({ accountId, task, binding, directory, mode })
      }
    },
    [accountId, task, binding, conversations.review, directory, threads]
  )
  useEffect(() => {
    const mode = pendingWorkflow.current
    if (mode && task && workspace.result) {
      pendingWorkflow.current = null
      if (
        (mode === 'review' &&
          task.reviewerId === accountId &&
          task.status === 'READY_FOR_ACCEPTANCE') ||
        (mode === 'plan' &&
          task.ownerId === accountId &&
          (task.status === 'IN_PROGRESS' || (task.status === 'TODO' && task.canStart)))
      ) {
        openWorkflow(mode)
      }
    }
  }, [accountId, openWorkflow, task, workspace.result])
  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack}>
        <ArrowLeft className="size-4" />
        {t('taskHub.back', 'TaskHub tasks')}
      </Button>
      {!result ? <TaskHubLoading /> : null}
      {result && !result.ok ? (
        <div role="status" className="space-y-2 text-sm text-muted-foreground">
          <p>{taskHubError(t, result.error)}</p>
          <Button variant="outline" size="sm" onClick={refresh}>
            {t('taskHub.retry', 'Retry')}
          </Button>
        </div>
      ) : null}
      {task ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs text-muted-foreground">{task.code}</span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void openAppHttpLink(taskHubTaskUrl(task.id))}
              >
                <ExternalLink className="size-4" />
                {t('taskHub.openInTaskHub', 'Open in TaskHub')}
              </Button>
              {binding ||
              (task.ownerId === accountId &&
                (task.status === 'IN_PROGRESS' || (task.status === 'TODO' && task.canStart))) ? (
                <Button size="sm" onClick={() => openWorkflow('plan')}>
                  {binding
                    ? t('taskHub.openTaskWorkspace', 'Open task workspace')
                    : t('taskHub.planAction', 'Plan with AI')}
                </Button>
              ) : null}
              {task.reviewerId === accountId && task.status === 'READY_FOR_ACCEPTANCE' ? (
                <Button size="sm" onClick={() => openWorkflow('review')}>
                  {conversations.review
                    ? t('taskHub.openReviewConversation', 'Open review conversation')
                    : t('taskHub.reviewAction', 'Review with AI')}
                </Button>
              ) : null}
            </div>
          </div>
          <h2 className="break-words text-lg font-semibold">{task.title}</h2>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{taskHubStatus(t, task.status)}</span>
            {task.scopeName ? <span>{task.scopeName}</span> : null}
            {task.ownerName ? (
              <span>{t('taskHub.taskOwner', 'Owner: {{name}}', { name: task.ownerName })}</span>
            ) : null}
            {task.reviewerName ? (
              <span>
                {t('taskHub.taskReviewer', 'Reviewer: {{name}}', { name: task.reviewerName })}
              </span>
            ) : null}
            {task.progressPercent !== null ? (
              <span>
                {t('taskHub.taskProgress', '{{percent}}% complete', {
                  percent: task.progressPercent
                })}
              </span>
            ) : null}
            {task.plannedEndAt ? (
              <span>
                {t('taskHub.plannedEnd', 'Planned end: {{date}}', {
                  date: task.plannedEndAt.slice(0, 10)
                })}
              </span>
            ) : null}
          </div>
          {task.reviewerId === accountId && task.status === 'READY_FOR_ACCEPTANCE' ? (
            <TaskHubReviewProposalPanel accountId={accountId} taskId={id} />
          ) : null}
          <TaskHubWorkspaceBindingPanel accountId={accountId} taskId={id} binding={binding} />
          <TaskHubConversationPanel
            accountId={accountId}
            taskId={id}
            threads={threads}
            conversations={conversations}
            canReview={task.reviewerId === accountId}
          />
          <TaskHubWorkspacePanel
            result={workspace.result}
            save={async (directory) =>
              window.api?.taskHub?.saveWorkspace({ accountId, taskId: id }, directory)
            }
            refresh={workspace.refresh}
          />
          <div className="space-y-4 text-sm">
            {task.description ? (
              <p className="whitespace-pre-wrap break-words">{task.description}</p>
            ) : null}
            {task.acceptanceCriteria ? (
              <section className="space-y-1 border-t border-border pt-3">
                <h3 className="font-medium">{t('taskHub.acceptance', 'Acceptance criteria')}</h3>
                <p className="whitespace-pre-wrap break-words">{task.acceptanceCriteria}</p>
              </section>
            ) : null}
            {task.checklist.length ? (
              <section className="space-y-1 border-t border-border pt-3">
                <h3 className="font-medium">{t('taskHub.checklist', 'Checklist')}</h3>
                <ul className="list-disc space-y-1 pl-5">
                  {task.checklist.map((item) => (
                    <li key={item.id} className="break-words">
                      {item.title}{' '}
                      <span className="text-xs text-muted-foreground">
                        {taskHubStatus(t, item.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
          <TaskHubBusinessDetails
            task={task}
            accountId={accountId}
            activity={timeline.result?.ok ? timeline.result.data : undefined}
          />
          <TaskHubTimeline result={timeline.result} refresh={timeline.refresh} />
        </>
      ) : null}
    </div>
  )
}

export function TaskHubTasks({ initialTaskId }: { initialTaskId?: string }): React.JSX.Element {
  const t = useTranslate()
  const { result, refresh } = useTaskHubRead(readTasks)
  const { allThreads } = useAllAgentPaneThreads({ inbox: true })
  const [promptSettingsOpen, setPromptSettingsOpen] = useState(false)
  const [otherOpen, setOtherOpen] = useState(false)
  const [selection, setSelection] = useState<{
    id: string
    workflow: TaskHubWorkflowMode | null
  } | null>(initialTaskId ? { id: initialTaskId, workflow: null } : null)
  const selectedId = selection?.id
  const [query, setQuery] = useState('')
  const search = useDeferredValue(query.trim().toLowerCase())
  const accountId = result?.ok ? result.data.accountId : null
  const conversationLinks = result?.ok ? result.data.conversationLinks : {}
  const tasks = result?.ok
    ? result.data.tasks.filter(
        (task) => !search || `${task.code} ${task.title}`.toLowerCase().includes(search)
      )
    : []
  const otherCount = tasks.filter(({ status }) =>
    TASKHUB_OTHER_STATUSES.some((code) => code === status)
  ).length
  if (selectedId && accountId) {
    return (
      <div className="scrollbar-sleek h-full min-h-0 overflow-y-auto p-4" data-taskhub-tasks="">
        <TaskHubTaskDetail
          key={JSON.stringify([accountId, selectedId])}
          id={selectedId}
          accountId={accountId}
          threads={allThreads}
          conversations={conversationLinks[selectedId] ?? { workspace: null, review: null }}
          initialWorkflow={selection?.workflow ?? null}
          onBack={() => setSelection(null)}
        />
      </div>
    )
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-3" data-taskhub-tasks="">
      <div className="space-y-3 px-4 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="h-8 min-w-36 max-w-xs flex-1"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={t('taskHub.search', 'Search TaskHub tasks')}
            placeholder={t('taskHub.search', 'Search TaskHub tasks')}
          />
          <Button variant="outline" size="sm" onClick={() => setPromptSettingsOpen(true)}>
            {t('taskHub.promptSettings', 'TaskHub prompt presets')}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={!result}
            onClick={refresh}
            aria-label={t('taskHub.refresh', 'Refresh tasks')}
          >
            <RefreshCw className="size-4" />
          </Button>
          {accountId ? (
            <div className="ml-auto">
              <Button size="sm" variant="outline" onClick={() => setOtherOpen(true)}>
                <Layers className="size-4" />
                {t('taskHub.otherTasks', 'Other tasks')}
                <span className="tabular-nums text-muted-foreground">{otherCount}</span>
              </Button>
            </div>
          ) : null}
        </div>
        {!result ? <TaskHubLoading /> : null}
        {result && !result.ok ? (
          <p role="status" className="text-sm text-muted-foreground">
            {taskHubError(t, result.error)}
          </p>
        ) : null}
        {result?.ok && !tasks.length ? (
          <p className="text-sm text-muted-foreground">
            {t('taskHub.empty', 'No matching tasks.')}
          </p>
        ) : null}
      </div>
      {accountId ? (
        <TaskHubBoard
          conversationLinks={conversationLinks}
          tasks={tasks}
          threads={allThreads}
          showBlocked={
            result?.ok === true && result.data.tasks.some(({ status }) => status === 'BLOCKED')
          }
          otherOpen={otherOpen}
          onOtherOpenChange={setOtherOpen}
          onOpen={(id) => {
            setOtherOpen(false)
            setSelection({ id, workflow: null })
          }}
          onWorkflow={(id, workflow) => {
            setOtherOpen(false)
            const links = conversationLinks[id]
            if (workflow === 'plan' && links?.workspace) {
              openTaskHubWorkspace(links.workspace)
            } else if (workflow === 'review' && links?.review) {
              openTaskHubConversation(links.review, allThreads)
            } else {
              setSelection({ id, workflow })
            }
          }}
        />
      ) : null}
      {promptSettingsOpen ? (
        <TaskHubPromptSettings onClose={() => setPromptSettingsOpen(false)} />
      ) : null}
    </div>
  )
}
