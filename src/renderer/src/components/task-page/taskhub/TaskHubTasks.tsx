import { useCallback, useDeferredValue, useState } from 'react'
import { ArrowLeft, ExternalLink, LoaderCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { buildContainedLinkedContextBlock } from '@/lib/work-items/linked-work-item-context'
import { useAppStore } from '@/store'
import {
  taskHubTaskUrl,
  type TaskHubDetail,
  type TaskHubRole
} from '../../../../../shared/taskhub/taskhub-types'
import { taskHubError, taskHubStatus, useTaskHubRead } from './taskhub-resource'

const readTasks = () => window.api?.taskHub?.list()

function TaskHubLoading(): React.JSX.Element {
  const t = useTranslate()
  return (
    <p role="status" className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin" />
      {t('taskHub.loading', 'Loading TaskHub…')}
    </p>
  )
}

function taskHubDraft(task: TaskHubDetail): string {
  const checklist = task.checklist.map(({ status, title }) => `- [${status}] ${title}`).join('\n')
  return (
    buildContainedLinkedContextBlock({
      provider: 'taskhub',
      version: 1,
      renderedText: [
        `${task.code} ${task.title}`,
        taskHubTaskUrl(task.id),
        task.description,
        task.acceptanceCriteria && `Acceptance criteria:\n${task.acceptanceCriteria}`,
        checklist && `Checklist:\n${checklist}`
      ]
        .filter(Boolean)
        .join('\n\n')
    }) ?? ''
  )
}

function TaskHubTaskDetail({ id, onBack }: { id: string; onBack: () => void }): React.JSX.Element {
  const t = useTranslate()
  const openModal = useAppStore((state) => state.openModal)
  const read = useCallback(() => window.api?.taskHub?.detail(id), [id])
  const { result, refresh } = useTaskHubRead(read)
  const task = result?.ok ? result.data : null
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
              <Button
                size="sm"
                onClick={() =>
                  openModal('new-workspace-composer', {
                    prefilledName: `${task.code} ${task.title}`,
                    initialAgentDraft: taskHubDraft(task),
                    telemetrySource: 'sidebar'
                  })
                }
              >
                {t('taskHub.startWork', 'Start work in Orca')}
              </Button>
            </div>
          </div>
          <h2 className="break-words text-lg font-semibold">{task.title}</h2>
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
                      {item.title}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  )
}

export function TaskHubTasks(): React.JSX.Element {
  const t = useTranslate()
  const { result, refresh } = useTaskHubRead(readTasks)
  const [role, setRole] = useState<TaskHubRole>('task_owner')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const search = useDeferredValue(query.trim().toLowerCase())
  const tasks = result?.ok
    ? result.data.filter(
        (task) =>
          task.roles.includes(role) &&
          (!search || `${task.code} ${task.title}`.toLowerCase().includes(search))
      )
    : []
  return (
    <div className="scrollbar-sleek h-full min-h-0 overflow-y-auto p-4" data-taskhub-tasks="">
      {selectedId ? (
        <TaskHubTaskDetail id={selectedId} onBack={() => setSelectedId(null)} />
      ) : (
        <div className="mx-auto w-full max-w-4xl space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={role === 'task_owner' ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={role === 'task_owner'}
              onClick={() => setRole('task_owner')}
            >
              {t('taskHub.mine', 'Assigned to me')}
            </Button>
            <Button
              variant={role === 'acceptor' ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={role === 'acceptor'}
              onClick={() => setRole('acceptor')}
            >
              {t('taskHub.review', 'Awaiting my acceptance')}
            </Button>
            <Input
              className="h-8 min-w-36 max-w-xs flex-1"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label={t('taskHub.search', 'Search TaskHub tasks')}
              placeholder={t('taskHub.search', 'Search TaskHub tasks')}
            />
            <Button
              variant="ghost"
              size="icon"
              disabled={!result}
              onClick={refresh}
              aria-label={t('taskHub.refresh', 'Refresh tasks')}
            >
              <RefreshCw className="size-4" />
            </Button>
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
          {tasks.length ? (
            <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
              {tasks.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(task.id)}
                    className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 text-left text-sm hover:bg-accent focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">
                      {task.code}
                    </span>
                    <span className="min-w-0 flex-1 break-words">{task.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {taskHubStatus(t, task.status)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </div>
  )
}
