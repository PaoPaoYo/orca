import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { createActivityThreadActions } from '@/components/activity/thread-list/activity-thread-actions'
import { threadAgentStateLabel } from '@/components/activity/threads/activity-thread-presentation'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type { TaskHubBinding } from '../../../../../shared/taskhub/taskhub-binding'
import { taskHubError } from './taskhub-resource'
import { useAppStore } from '@/store'
import { findTaskHubConversation, taskHubConversation } from './taskhub-conversations'

export function TaskHubConversationPanel({
  accountId,
  taskId,
  binding,
  threads
}: {
  accountId: string
  taskId: string
  binding: TaskHubBinding | null
  threads: AgentPaneThread[]
}): React.JSX.Element {
  const t = useTranslate()
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState('')
  const thread = findTaskHubConversation(binding, threads)
  const candidates = threads.map((candidate) => ({
    candidate,
    key: JSON.stringify([candidate.worktree.id, candidate.paneKey])
  }))
  const selectedThread = candidates.find(({ key }) => key === selected)?.candidate
  const changeBinding = (candidate: AgentPaneThread | null): void => {
    setSaving(true)
    const next = candidate ? taskHubConversation(candidate) : null
    const request = window.api?.taskHub?.bind({ accountId, taskId }, next, binding)
    void Promise.resolve(request)
      .then((result) => {
        if (result?.ok) {
          setEditing(false)
          setSelected('')
        } else {
          toast.error(taskHubError(t, result?.error ?? 'request-failed'))
        }
      })
      .catch(() => {
        toast.error(
          t('taskHub.bindingError', 'Could not save the conversation binding on this device.')
        )
      })
      .finally(() => setSaving(false))
  }
  const openConversation = (): void => {
    if (!thread) {
      return
    }
    const { acknowledgeAgents, unacknowledgeAgents } = useAppStore.getState()
    createActivityThreadActions({
      getMarkAllReadThreads: () => threads,
      acknowledgeAgents,
      unacknowledgeAgents
    }).selectThread(thread)
  }
  return (
    <section className="space-y-2 rounded-md border border-border p-3 text-sm">
      <h3 className="font-medium">{t('taskHub.conversation', 'Conversation')}</h3>
      {binding ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 break-words">{thread?.paneTitle ?? binding.title}</span>
          <span className="text-xs text-muted-foreground">
            {thread
              ? threadAgentStateLabel(thread, t)
              : t('taskHub.sessionUnavailable', 'Conversation unavailable')}
          </span>
        </div>
      ) : null}
      {editing ? (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selected} onValueChange={setSelected}>
            <SelectTrigger
              className="w-full max-w-sm"
              aria-label={t('taskHub.chooseConversation', 'Choose an Orca conversation')}
            >
              <SelectValue
                placeholder={t('taskHub.chooseConversation', 'Choose an Orca conversation')}
              />
            </SelectTrigger>
            <SelectContent>
              {candidates.map(({ candidate, key }) => (
                <SelectItem key={key} value={key}>
                  {candidate.paneTitle} · {candidate.worktree.displayName} ·{' '}
                  {threadAgentStateLabel(candidate, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            disabled={saving || !selectedThread}
            onClick={() => selectedThread && changeBinding(selectedThread)}
          >
            {t('taskHub.saveBinding', 'Save binding')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setEditing(false)
              setSelected('')
            }}
          >
            {t('taskHub.bindingCancel', 'Cancel')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {thread ? (
            <Button size="sm" variant="secondary" onClick={openConversation}>
              {t('taskHub.openConversation', 'Open conversation')}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            disabled={threads.length === 0}
            onClick={() => setEditing(true)}
          >
            {binding
              ? t('taskHub.replaceBinding', 'Change binding')
              : t('taskHub.bindConversation', 'Bind conversation')}
          </Button>
          {binding ? (
            <Button size="sm" variant="ghost" disabled={saving} onClick={() => changeBinding(null)}>
              {t('taskHub.unbindConversation', 'Unbind')}
            </Button>
          ) : null}
          {!binding && threads.length === 0 ? (
            <span className="text-xs text-muted-foreground">
              {t(
                'taskHub.noConversations',
                'Start a workspace with an agent to bind its conversation.'
              )}
            </span>
          ) : null}
        </div>
      )}
    </section>
  )
}
