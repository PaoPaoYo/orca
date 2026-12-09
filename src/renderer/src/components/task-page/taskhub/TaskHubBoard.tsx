import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  activityThreadStatusId,
  threadAgentStateLabel
} from '@/components/activity/threads/activity-thread-presentation'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type { TaskHubBinding } from '../../../../../shared/taskhub/taskhub-binding'
import { useTranslate } from '@/i18n/use-translate'
import type { TaskHubTask } from '../../../../../shared/taskhub/taskhub-types'
import { findTaskHubConversation } from './taskhub-conversations'
import { groupTaskHubCards, type TaskHubBoardCard } from './taskhub-board-order'
import { taskHubStatus } from './taskhub-resource'

function conversationAttention(thread: AgentPaneThread | undefined): TaskHubBoardCard['attention'] {
  if (!thread) {
    return 'none'
  }
  // Activity retains historical states. They should not count as a current request or running turn.
  switch (thread.currentAgentState) {
    case 'waiting':
      return 'input'
    case 'blocked': {
      const activity = thread.currentAgentEntry
      if (activity?.programStatus?.kind === 'question') {
        return 'input'
      }
      return activity?.structuredHostOwned || activity?.programStatus?.kind === 'permission'
        ? 'approval'
        : 'blocked'
    }
    case 'working':
    case 'monitoring':
      return activityThreadStatusId(thread) === 'failed' ? 'none' : 'working'
    case 'unverifiable':
    case null:
      return 'none'
  }
}

export function TaskHubBoard({
  bindings,
  tasks,
  threads,
  onOpen,
  onReview
}: {
  bindings: Record<string, TaskHubBinding | null>
  tasks: readonly TaskHubTask[]
  threads: readonly AgentPaneThread[]
  onOpen: (taskId: string) => void
  onReview: (taskId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const sections = groupTaskHubCards(
    tasks.map((task) => {
      const binding = bindings[task.id] ?? null
      const thread = findTaskHubConversation(binding, threads)
      return {
        task,
        binding,
        thread,
        attention: conversationAttention(thread),
        unread: thread?.unread === true
      }
    })
  )
  return (
    <div className="scrollbar-sleek flex min-h-0 flex-1 items-stretch gap-3 overflow-x-auto px-4 pb-4">
      {sections.map(({ status, cards }) => (
        <section
          key={status}
          data-taskhub-column={status}
          aria-label={taskHubStatus(t, status)}
          className="flex min-h-0 min-w-60 flex-1 flex-col rounded-md border border-border bg-muted/20"
        >
          <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-3">
            <h2 className="truncate text-xs font-semibold">{taskHubStatus(t, status)}</h2>
            <span className="text-xs tabular-nums text-muted-foreground">{cards.length}</span>
          </div>
          <ul className="scrollbar-sleek min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
            {cards.map(({ task, binding, thread, unread, attention }) => (
              <li key={task.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => onOpen(task.id)}
                  className="block w-full space-y-1.5 rounded-md border border-border bg-background p-2.5 text-left hover:bg-accent focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex items-center justify-between gap-2 font-mono text-xs text-muted-foreground">
                    {task.code}
                    {task.priority ? <span>{task.priority}</span> : null}
                  </span>
                  <span className="block break-words text-sm font-medium">{task.title}</span>
                  {task.dueAt ? (
                    <span className="block text-xs text-muted-foreground">
                      {t('taskHub.dueAt', 'Due {{date}}', { date: task.dueAt.slice(0, 10) })}
                    </span>
                  ) : null}
                  {binding ? (
                    <span
                      className="block truncate text-xs text-muted-foreground"
                      title={thread?.paneTitle ?? binding.title}
                    >
                      {thread?.paneTitle ?? binding.title}
                    </span>
                  ) : null}
                  {binding ? (
                    <span className="flex flex-wrap gap-1">
                      {unread ? (
                        <Badge variant="secondary">{t('taskHub.sessionUnread', 'Unread')}</Badge>
                      ) : null}
                      <Badge
                        variant={
                          attention === 'input' ||
                          attention === 'approval' ||
                          attention === 'blocked'
                            ? 'warning'
                            : 'compactMuted'
                        }
                      >
                        {attention === 'approval'
                          ? t('taskHub.sessionApproval', 'Waiting for approval')
                          : attention === 'input'
                            ? t('taskHub.sessionInput', 'Waiting for input')
                            : thread
                              ? threadAgentStateLabel(thread, t)
                              : t('taskHub.sessionUnavailable', 'Conversation unavailable')}
                      </Badge>
                    </span>
                  ) : null}
                </button>
                {status === 'READY_FOR_ACCEPTANCE' && task.roles.includes('acceptor') ? (
                  <Button size="sm" variant="outline" onClick={() => onReview(task.id)}>
                    {t('taskHub.reviewAction', 'Review with AI')}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
