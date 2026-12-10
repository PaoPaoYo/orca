import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { CalendarClock, CircleCheck, Flag, Folder, LoaderCircle, PanelsTopLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { activityThreadStatusId } from '@/components/activity/threads/activity-thread-presentation'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import { useTranslate } from '@/i18n/use-translate'
import type { TaskHubConversationLinks } from '../../../../../shared/taskhub/taskhub-binding'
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
    case null:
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
  session,
  unread,
  onOpen,
  onWorkflow
}: {
  task: TaskHubTask
  links: TaskHubConversationLinks
  session: CardSession | null
  unread: boolean
  onOpen: (id: string) => void
  onWorkflow: (id: string, mode: 'plan' | 'review') => void
}): React.JSX.Element {
  const t = useTranslate()
  const showsTaskAction =
    Boolean(links.workspace) ||
    (task.roles.includes('task_owner') && (task.status === 'TODO' || task.status === 'IN_PROGRESS'))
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
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <li className="rounded-md border border-border bg-card text-card-foreground hover:bg-accent">
          <button
            type="button"
            onClick={() => onOpen(task.id)}
            className="block w-full space-y-1.5 rounded-md px-3 pt-2.5 pb-2 text-left focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="mr-auto font-mono text-2xs text-muted-foreground">{task.code}</span>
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
            <span
              className="line-clamp-2 break-words text-sm leading-snug font-semibold"
              title={task.title}
            >
              {task.title}
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-2xs text-muted-foreground">
              {task.scopeName ? (
                <span
                  className="inline-flex min-w-0 max-w-full items-center gap-1"
                  title={task.scopeName}
                >
                  <Folder className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{task.scopeName}</span>
                </span>
              ) : null}
              {task.priority ? (
                <span
                  className={`inline-flex shrink-0 items-center gap-1 font-medium ${priorityStyle[task.priority] ?? ''}`}
                >
                  <Flag className="size-3" aria-hidden="true" />
                  {task.priority}
                </span>
              ) : null}
              {task.ownerName || task.reviewerName ? (
                <span className="inline-flex shrink-0 items-center gap-1">
                  {task.ownerName ? (
                    <CardPerson
                      name={task.ownerName}
                      label={t('taskHub.taskOwner', 'Owner: {{name}}', { name: task.ownerName })}
                    />
                  ) : null}
                  {task.reviewerName ? (
                    <CardPerson
                      name={task.reviewerName}
                      label={t('taskHub.taskReviewer', 'Reviewer: {{name}}', {
                        name: task.reviewerName
                      })}
                    />
                  ) : null}
                </span>
              ) : null}
              {task.dueAt ? (
                <span
                  className="inline-flex shrink-0 items-center gap-1"
                  title={t('taskHub.dueAt', 'Due {{date}}', { date: task.dueAt.slice(0, 10) })}
                >
                  <CalendarClock aria-hidden="true" className="size-3" />
                  <time dateTime={task.dueAt}>{task.dueAt.slice(0, 10)}</time>
                </span>
              ) : null}
            </span>
          </button>
          {session ||
          typeof task.progressPercent === 'number' ||
          links.workspace ||
          showsReviewAction ? (
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border px-3 py-1.5 text-2xs text-muted-foreground">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                {session ? (
                  <span className="inline-flex items-center gap-1">
                    {session.state === 'running' ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-3 shrink-0 animate-spin text-callout-note motion-reduce:animate-none"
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
              </div>
              {links.workspace || showsReviewAction ? (
                <div className="flex shrink-0 items-center gap-0.5">
                  {links.workspace ? (
                    <ConversationAction
                      kind="workspace"
                      label={t('taskHub.openTaskWorkspace', 'Open task workspace')}
                      onClick={() => onWorkflow(task.id, 'plan')}
                    />
                  ) : null}
                  {links.review ? (
                    <ConversationAction
                      kind="review"
                      label={t('taskHub.openReviewConversation', 'Open review conversation')}
                      onClick={() => onWorkflow(task.id, 'review')}
                    />
                  ) : needsReview ? (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => onWorkflow(task.id, 'review')}
                    >
                      {t('taskHub.reviewAction', 'Review with AI')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </li>
      </ContextMenuTrigger>
      <ContextMenuContent>
        {showsTaskAction ? (
          <ContextMenuItem onSelect={() => onWorkflow(task.id, 'plan')}>
            {links.workspace
              ? t('taskHub.openTaskWorkspace', 'Open task workspace')
              : t('taskHub.planAction', 'Plan with AI')}
          </ContextMenuItem>
        ) : null}
        {showsReviewAction ? (
          <ContextMenuItem onSelect={() => onWorkflow(task.id, 'review')}>
            {links.review
              ? t('taskHub.openReviewConversation', 'Open review conversation')
              : t('taskHub.reviewAction', 'Review with AI')}
          </ContextMenuItem>
        ) : null}
        {showsTaskAction || showsReviewAction ? <ContextMenuSeparator /> : null}
        <ContextMenuItem onSelect={() => onOpen(task.id)}>
          {t('taskHub.openTaskDetails', 'Open task details')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

function CardPerson({ name, label }: { name: string; label: string }): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label={label}
          className="inline-flex size-4 items-center justify-center rounded-full bg-secondary text-3xs font-medium text-secondary-foreground"
        >
          {Array.from(name.trim()).at(0)}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

function ConversationAction({
  kind,
  label,
  onClick
}: {
  kind: 'workspace' | 'review'
  label: string
  onClick: () => void
}): React.JSX.Element {
  const Icon = kind === 'review' ? CircleCheck : PanelsTopLeft
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost-inset" size="icon-xs" aria-label={label} onClick={onClick}>
          <Icon aria-hidden="true" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
