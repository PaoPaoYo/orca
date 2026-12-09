import { useState } from 'react'
import { Check, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItemSlot } from '@/components/ui/radio-group'
import { useTranslate } from '@/i18n/use-translate'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import {
  sameTaskHubConversation,
  type TaskHubBinding,
  type TaskHubConversationKind
} from '../../../../../shared/taskhub/taskhub-binding'
import type { TaskHubFailure, TaskHubResult } from '../../../../../shared/taskhub/taskhub-types'
import { taskHubConversation } from './taskhub-conversations'
import { taskHubError, useTaskHubRead } from './taskhub-resource'

const readConversations = () => window.api?.taskHub?.listConversations()

function conversationKey({ hostId, paneKey, workspaceId, sessionId }: TaskHubBinding): string {
  return JSON.stringify([hostId, workspaceId, paneKey, sessionId])
}

export function TaskHubConversationDialog({
  kind,
  current,
  threads,
  projects,
  save,
  onClose,
  onRestoreFocus
}: {
  kind: TaskHubConversationKind
  current: TaskHubBinding | null
  threads: AgentPaneThread[]
  projects: ReadonlyMap<string, string>
  save: (binding: TaskHubBinding) => Promise<TaskHubResult<null>> | undefined
  onClose: () => void
  onRestoreFocus: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<TaskHubFailure | null>(null)
  const { result } = useTaskHubRead(readConversations)
  const catalog = result?.ok ? result.data : []
  const active = threads.map(taskHubConversation)
  const options = [
    ...active,
    ...catalog.filter((item) => !active.some((thread) => sameTaskHubConversation(item, thread)))
  ]
    .filter((item) => !current || !sameTaskHubConversation(current, item))
    .map((item) => ({
      item,
      key: conversationKey(item),
      detail: [item.agent, projects.get(item.workspaceId)].filter(Boolean).join(' · ')
    }))
  const visible = options
    .filter(({ item, detail }) =>
      [item.title, detail].join(' ').toLowerCase().includes(query.trim().toLowerCase())
    )
    .slice(0, 50)
  const choice = visible.find(({ key }) => key === selected)?.item
  const submit = async (): Promise<void> => {
    if (!choice || saving) {
      return
    }
    setSaving(true)
    setError(null)
    try {
      const saved = await save(choice)
      if (saved?.ok) {
        onClose()
      } else {
        setError(saved?.error ?? 'request-failed')
      }
    } catch {
      setError('request-failed')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) {
          onClose()
        }
      }}
    >
      <DialogContent
        size="form"
        scrollable
        busy={saving}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onRestoreFocus()
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {kind === 'task'
              ? t('taskHub.bindTaskConversationTitle', 'Bind task conversation')
              : t('taskHub.bindReviewConversationTitle', 'Bind review conversation')}
          </DialogTitle>
          <DialogDescription>
            {t('taskHub.bindConversationDescription', 'Choose an existing conversation in Orca.')}
          </DialogDescription>
        </DialogHeader>
        <Input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setSelected('')
            setError(null)
          }}
          aria-label={t('taskHub.searchConversations', 'Search conversations')}
          placeholder={t('taskHub.searchConversations', 'Search conversations')}
        />
        <div className="scrollbar-sleek max-h-64 min-h-32 overflow-y-auto rounded-md border border-border p-1">
          {visible.length ? (
            <RadioGroup
              layout="rows"
              value={selected}
              onValueChange={setSelected}
              disabled={saving}
              aria-label={t('taskHub.chooseConversation', 'Choose an Orca conversation')}
            >
              {visible.map(({ item, key, detail }) => (
                <RadioGroupItemSlot key={key} value={key}>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-auto min-h-10 w-full justify-start"
                  >
                    <MessageSquare
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="grid min-w-0 flex-1 text-left">
                      <span className="truncate">{item.title}</span>
                      {detail ? (
                        <span className="truncate text-xs text-muted-foreground">{detail}</span>
                      ) : null}
                    </span>
                    {selected === key ? <Check className="size-4" aria-hidden="true" /> : null}
                  </Button>
                </RadioGroupItemSlot>
              ))}
            </RadioGroup>
          ) : (
            <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
              {!result
                ? t('taskHub.loadingConversations', 'Loading conversations…')
                : result.ok
                  ? t('taskHub.noConversations', 'No matching Orca conversations.')
                  : taskHubError(t, result.error)}
            </p>
          )}
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {taskHubError(t, error)}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" disabled={saving}>
              {t('taskHub.bindingCancel', 'Cancel')}
            </Button>
          </DialogClose>
          <Button disabled={!choice || saving} onClick={() => void submit()}>
            {t('taskHub.saveBinding', 'Save binding')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
