import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { threadAgentStateLabel } from '@/components/activity/threads/activity-thread-presentation'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type {
  TaskHubBinding,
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
}): React.JSX.Element | null {
  const t = useTranslate()
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const invoker = useRef<HTMLButtonElement>(null)
  const allWorktrees = useAppStore((state) => state.allWorktrees)
  const projects = new Map(allWorktrees().map(({ id, displayName }) => [id, displayName]))
  const save = (binding: TaskHubBinding | null) =>
    window.api?.taskHub?.changeConversation(
      { accountId, taskId },
      'review',
      binding,
      conversations.review
    )
  const unbind = (): void => {
    setSaving(true)
    void Promise.resolve(save(null))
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
  const binding = conversations.review
  if (!canReview && !binding) {
    return null
  }
  const thread = findTaskHubConversation(binding, threads)
  return (
    <section className="space-y-3 rounded-md border border-border p-3 text-sm">
      <h3 className="font-medium">{t('taskHub.reviewConversation', 'Review conversation')}</h3>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 break-words text-xs text-muted-foreground">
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
              setEditing(true)
            }}
          >
            {binding
              ? t('taskHub.changeConversation', 'Change conversation')
              : t('taskHub.bindConversation', 'Bind conversation')}
          </Button>
          {binding ? (
            <Button size="sm" variant="ghost" disabled={saving} onClick={unbind}>
              {t('taskHub.unbindConversation', 'Unbind')}
            </Button>
          ) : null}
        </div>
      </div>
      {editing ? (
        <TaskHubConversationDialog
          current={binding}
          threads={threads}
          projects={projects}
          save={save}
          onClose={() => setEditing(false)}
          onRestoreFocus={() => invoker.current?.focus()}
        />
      ) : null}
    </section>
  )
}
