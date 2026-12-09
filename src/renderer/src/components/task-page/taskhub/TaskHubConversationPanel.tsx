import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { threadAgentStateLabel } from '@/components/activity/threads/activity-thread-presentation'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import {
  sameTaskHubConversation,
  type TaskHubBinding,
  type TaskHubConversationKind,
  type TaskHubConversationLinks
} from '../../../../../shared/taskhub/taskhub-binding'
import type { TaskHubResult } from '../../../../../shared/taskhub/taskhub-types'
import { taskHubError, useTaskHubRead } from './taskhub-resource'
import { useAppStore } from '@/store'
import {
  findTaskHubConversation,
  openTaskHubConversation,
  taskHubConversation
} from './taskhub-conversations'
function conversationKey({ hostId, paneKey, workspaceId, sessionId }: TaskHubBinding): string {
  return JSON.stringify([hostId, workspaceId, paneKey, sessionId])
}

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
  const [selected, setSelected] = useState('')
  const [query, setQuery] = useState('')
  const read = useCallback(
    () => (editing ? window.api?.taskHub?.listConversations() : undefined),
    [editing]
  )
  const inventory = useTaskHubRead(read)
  const catalog = inventory.result?.ok ? inventory.result.data : []
  const allWorktrees = useAppStore((state) => state.allWorktrees)
  const projects = new Map(allWorktrees().map(({ id, displayName }) => [id, displayName]))
  const active = editing ? threads.map(taskHubConversation) : []
  const options = [
    ...active,
    ...catalog.filter((item) => !active.some((thread) => sameTaskHubConversation(item, thread)))
  ]
    .filter(
      (item) =>
        !editing ||
        !conversations[editing] ||
        !sameTaskHubConversation(conversations[editing], item)
    )
    .map((item) => ({
      item,
      key: conversationKey(item),
      label: [item.agent, item.title, projects.get(item.workspaceId)].filter(Boolean).join(' · ')
    }))
  const results = options
    .filter(({ label }) => label.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 50)
  const choice = options.find(({ key }) => key === selected)?.item
  const change = (
    run: () => Promise<TaskHubResult<null>> | undefined,
    closeAfter = false
  ): void => {
    setSaving(true)
    void Promise.resolve(run())
      .then((result) => {
        if (!result?.ok) {
          toast.error(taskHubError(t, result?.error ?? 'request-failed'))
        } else if (closeAfter) {
          setEditing(null)
          setSelected('')
          setQuery('')
        }
      })
      .catch(() =>
        toast.error(
          t('taskHub.bindingError', 'Could not save the conversation binding on this device.')
        )
      )
      .finally(() => setSaving(false))
  }
  const edit = (kind: TaskHubConversationKind, binding: TaskHubBinding | null): void => {
    change(
      () =>
        window.api?.taskHub?.changeConversation(
          { accountId, taskId },
          kind,
          binding,
          conversations[kind]
        ),
      Boolean(binding)
    )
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
                onClick={() => {
                  setEditing(kind)
                  setSelected('')
                  setQuery('')
                }}
              >
                {binding
                  ? t('taskHub.changeConversation', 'Change conversation')
                  : t('taskHub.bindConversation', 'Bind conversation')}
              </Button>
              {binding ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => edit(kind, null)}
                >
                  {t('taskHub.unbindConversation', 'Unbind')}
                </Button>
              ) : null}
            </div>
          </div>
        )
      })}
      {editing ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="h-8 max-w-sm"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setSelected('')
            }}
            aria-label={t('taskHub.searchConversations', 'Search conversations')}
            placeholder={t('taskHub.searchConversations', 'Search conversations')}
          />
          <Select value={selected} onValueChange={setSelected} disabled={!results.length}>
            <SelectTrigger
              className="w-full max-w-sm"
              aria-label={t('taskHub.chooseConversation', 'Choose an Orca conversation')}
            >
              <SelectValue
                placeholder={t('taskHub.chooseConversation', 'Choose an Orca conversation')}
              />
            </SelectTrigger>
            <SelectContent>
              {results.map(({ key, label }) => (
                <SelectItem key={key} value={key}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            disabled={saving || !choice}
            onClick={() => choice && edit(editing, choice)}
          >
            {t('taskHub.saveBinding', 'Save binding')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setEditing(null)
              setSelected('')
              setQuery('')
            }}
          >
            {t('taskHub.bindingCancel', 'Cancel')}
          </Button>
          {!results.length && !inventory.refreshing ? (
            <p className="text-xs text-muted-foreground">
              {t('taskHub.noConversations', 'No matching Orca conversations.')}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
