import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { taskHubConversationActionLabel } from './taskhub-conversations'
import { CalendarClock, LoaderCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { activityThreadStatusId } from '@/components/activity/threads/activity-thread-presentation'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import { useTranslate } from '@/i18n/use-translate'
import type {
  TaskHubBinding,
  TaskHubConversationLinks
} from '../../../../../shared/taskhub/taskhub-binding'
import type { TaskHubTask } from '../../../../../shared/taskhub/taskhub-types'
import type { TaskHubBoardCard } from './taskhub-board-order'

type CardSession = {
  attention: TaskHubBoardCard['attention']
  state: 'running' | 'idle' | 'stopped' | 'unknown'
}

export function taskHubCardSession(thread: AgentPaneThread | undefined): CardSession {
  if (!thread || thread.currentAgentState === 'unverifiable') {
    return { attention: 'none', state: 'unknown' }
  }
  const state = activityThreadStatusId(thread)
  if (state === 'failed' || state === 'interrupted') {
    return { attention: 'none', state: 'stopped' }
  }
  const program = thread.currentAgentEntry?.programStatus?.kind
  switch (thread.currentAgentState) {
    case 'waiting':
      return { attention: 'input', state: 'running' }
    case 'blocked':
      if (program === 'question') {
        return { attention: 'input', state: 'running' }
      }
      return program === 'permission' || thread.currentAgentEntry?.structuredHostOwned
        ? { attention: 'approval', state: 'running' }
        : { attention: 'blocked', state: 'unknown' }
    case 'working':
    case 'monitoring':
      return { attention: 'working', state: 'running' }
    default:
      return { attention: 'none', state: state === 'done' || state === 'idle' ? 'idle' : 'unknown' }
  }
}

const priorityStyle: Record<string, string> = {
  P0: 'text-destructive',
  P1: 'text-status-warning-text',
  P2: 'text-callout-note',
  P3: 'text-muted-foreground'
}

export function TaskHubCard({
  task,
  links,
  binding,
  thread,
  session,
  unread,
  onOpen,
  onWorkflow
}: {
  task: TaskHubTask
  links: TaskHubConversationLinks
  binding: TaskHubBinding | null
  thread?: AgentPaneThread
  session: CardSession | null
  unread: boolean
  onOpen: (id: string) => void
  onWorkflow: (id: string, mode: 'plan' | 'review') => void
}): React.JSX.Element {
  const t = useTranslate()
  const showsTaskAction =
    task.roles.includes('task_owner') &&
    (Boolean(links.task) || task.status === 'TODO' || task.status === 'IN_PROGRESS')
  const needsReview = task.status === 'READY_FOR_ACCEPTANCE' && task.roles.includes('acceptor')
  const showsReviewAction = needsReview || Boolean(links.review)
  const takeover =
    task.takeover &&
    (task.status === 'TODO' ||
      task.status === 'IN_PROGRESS' ||
      task.status === 'BLOCKED' ||
      task.status === 'REJECTED')
  const attention = session?.attention
  const intervention =
    attention === 'input' ||
    attention === 'approval' ||
    session?.state === 'idle' ||
    session?.state === 'stopped'
  const sessionLabel =
    session?.state === 'running'
      ? t('taskHub.sessionRunning', 'Processing…')
      : session?.state === 'idle'
        ? t('taskHub.sessionIdle', 'Conversation idle')
        : session?.state === 'stopped'
          ? t('taskHub.sessionStopped', 'Conversation stopped')
          : t('taskHub.sessionUnknown', 'Conversation status unknown')
  return (
    <li className="space-y-1 rounded-md border border-border bg-background">
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <button
            type="button"
            onClick={() => onOpen(task.id)}
            className="block w-full space-y-2 rounded-md p-2.5 text-left hover:bg-accent focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="mr-auto font-mono text-xs text-muted-foreground">{task.code}</span>
              {task.pendingRevision ? (
                <Badge variant="warning">
                  {t('taskHub.revisionPending', 'Checklist revision pending')}
                </Badge>
              ) : null}
              {needsReview ? (
                <Badge variant="secondary">
                  {t('taskHub.needsMyReview', 'Needs my acceptance')}
                </Badge>
              ) : null}
              {takeover ? (
                <Badge variant={intervention ? 'warning' : 'compactOutline'}>
                  {intervention
                    ? t('taskHub.takeoverNeedsAttention', 'Needs manual attention')
                    : t('taskHub.takeoverActive', 'Taken over')}
                </Badge>
              ) : null}
              {unread ? (
                <span
                  role="img"
                  className="size-2 shrink-0 rounded-full bg-callout-note"
                  aria-label={t('taskHub.unreadUpdates', 'Unread updates')}
                />
              ) : null}
            </span>
            <span className="block break-words text-sm font-medium">{task.title}</span>
            <span className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {task.scopeName ? (
                <span className="max-w-full truncate" title={task.scopeName}>
                  {task.scopeName}
                </span>
              ) : null}
              {task.priority ? (
                <span className={priorityStyle[task.priority]}>{task.priority}</span>
              ) : null}
              {task.ownerName ? (
                <span>{t('taskHub.taskOwner', 'Owner: {{name}}', { name: task.ownerName })}</span>
              ) : null}
              {task.reviewerName ? (
                <span>
                  {t('taskHub.taskReviewer', 'Reviewer: {{name}}', { name: task.reviewerName })}
                </span>
              ) : null}
              {task.dueAt ? (
                <span className="inline-flex items-center gap-1">
                  <CalendarClock aria-hidden="true" className="size-3" />
                  {t('taskHub.dueAt', 'Due {{date}}', { date: task.dueAt.slice(0, 10) })}
                </span>
              ) : null}
            </span>
            {binding ? (
              <span
                className="block truncate text-xs text-muted-foreground"
                title={thread?.paneTitle ?? binding.title}
              >
                {thread?.paneTitle ?? binding.title}
              </span>
            ) : null}
            {session || typeof task.progressPercent === 'number' ? (
              <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                {session ? (
                  <span className="inline-flex items-center gap-1">
                    {session.state === 'running' ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-3 animate-spin text-callout-note motion-reduce:animate-none"
                      />
                    ) : null}
                    {sessionLabel}
                  </span>
                ) : null}
                {attention === 'input' ? (
                  <Badge variant="warning">{t('taskHub.sessionInput', 'Needs input')}</Badge>
                ) : null}
                {attention === 'approval' ? (
                  <Badge variant="warning">
                    {t('taskHub.sessionApproval', 'Waiting for approval')}
                  </Badge>
                ) : null}
                {typeof task.progressPercent === 'number' ? (
                  <span className="tabular-nums">
                    {t('taskHub.platformProgress', 'Platform progress {{percent}}%', {
                      percent: task.progressPercent
                    })}
                  </span>
                ) : null}
              </span>
            ) : null}
          </button>
        </ContextMenuTrigger>
        <ContextMenuContent>
          {showsTaskAction ? (
            <ContextMenuItem onSelect={() => onWorkflow(task.id, 'plan')}>
              {taskHubConversationActionLabel(t, 'task', links.task)}
            </ContextMenuItem>
          ) : null}
          {showsReviewAction ? (
            <ContextMenuItem onSelect={() => onWorkflow(task.id, 'review')}>
              {taskHubConversationActionLabel(t, 'review', links.review)}
            </ContextMenuItem>
          ) : null}
          {showsTaskAction || showsReviewAction ? <ContextMenuSeparator /> : null}
          <ContextMenuItem onSelect={() => onOpen(task.id)}>
            {t('taskHub.openTaskDetails', 'Open task details')}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {needsReview ? (
        <div className="px-2.5 pb-2.5">
          <Button size="sm" variant="outline" onClick={() => onWorkflow(task.id, 'review')}>
            {taskHubConversationActionLabel(t, 'review', links.review)}
          </Button>
        </div>
      ) : null}
    </li>
  )
}
