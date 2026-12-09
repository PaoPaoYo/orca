import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { threadAgentStateLabel } from '@/components/activity/threads/activity-thread-presentation'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type {
  TaskHubBinding,
  TaskHubConversationKind,
  TaskHubConversationLinks
} from '../../../../../shared/taskhub/taskhub-binding'
import { taskHubError } from './taskhub-resource'
import { useAppStore } from '@/store'
import { findTaskHubConversation, openTaskHubConversation } from './taskhub-conversations'
import { TaskHubConversationDialog } from './TaskHubConversationDialog'

export function TaskHubConversationPanel({
  accountId,
  taskId,
  conversations,
  canReview,
  threads
}: {
  accountId: string
  taskId: string
  conversations: TaskHubConversationLinks
  canReview: boolean
  threads: AgentPaneThread[]
}): React.JSX.Element {
  const t = useTranslate()
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<TaskHubConversationKind | null>(null)
  const invoker = useRef<HTMLButtonElement>(null)
  const allWorktrees = useAppStore((state) => state.allWorktrees)
  const projects = new Map(allWorktrees().map(({ id, displayName }) => [id, displayName]))
  const save = (kind: TaskHubConversationKind, binding: TaskHubBinding | null) =>
    window.api?.taskHub?.changeConversation(
      { accountId, taskId },
      kind,
      binding,
      conversations[kind]
    )
  const unbind = (kind: TaskHubConversationKind): void => {
    setSaving(true)
    void Promise.resolve(save(kind, null))
      .then((result) => {
        if (!result?.ok) {
          toast.error(taskHubError(t, result?.error ?? 'request-failed'))
        }
      })
      .catch(() =>
        toast.error(
          t('taskHub.bindingError', 'Could not save the conversation binding on this device.')
        )
      )
      .finally(() => setSaving(false))
  }
  const visibleKinds: TaskHubConversationKind[] =
    canReview || conversations.review ? ['task', 'review'] : ['task']
  return (
    <section className="space-y-3 rounded-md border border-border p-3 text-sm">
      <h3 className="font-medium">{t('taskHub.conversation', 'Conversation')}</h3>
      {visibleKinds.map((kind) => {
        const binding = conversations[kind]
        const thread = findTaskHubConversation(binding, threads)
        const label =
          kind === 'task'
            ? t('taskHub.taskConversation', 'Task conversation')
            : t('taskHub.reviewConversation', 'Review conversation')
        return (
          <div key={kind} className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="font-medium">{label}</div>
              <div className="break-words text-xs text-muted-foreground">
                {binding
                  ? [
                      binding.agent,
                      thread?.paneTitle ?? binding.title,
                      thread ? threadAgentStateLabel(thread, t) : projects.get(binding.workspaceId)
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : t('taskHub.conversationUnbound', 'No conversation linked')}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {binding ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => openTaskHubConversation(binding, threads)}
                >
                  {t('taskHub.openConversation', 'Open conversation')}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={(event) => {
                  invoker.current = event.currentTarget
                  setEditing(kind)
                }}
              >
                {binding
                  ? t('taskHub.changeConversation', 'Change conversation')
                  : t('taskHub.bindConversation', 'Bind conversation')}
              </Button>
              {binding ? (
                <Button size="sm" variant="ghost" disabled={saving} onClick={() => unbind(kind)}>
                  {t('taskHub.unbindConversation', 'Unbind')}
                </Button>
              ) : null}
            </div>
          </div>
        )
      })}
      {editing ? (
        <TaskHubConversationDialog
          key={editing}
          kind={editing}
          current={conversations[editing]}
          threads={threads}
          projects={projects}
          save={(binding) => save(editing, binding)}
          onClose={() => setEditing(null)}
          onRestoreFocus={() => invoker.current?.focus()}
        />
      ) : null}
    </section>
  )
}
