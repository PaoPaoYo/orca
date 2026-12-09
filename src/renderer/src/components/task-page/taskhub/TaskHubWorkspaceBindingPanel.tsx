import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItemSlot } from '@/components/ui/radio-group'
import { useTranslate } from '@/i18n/use-translate'
import {
  allTaskHubWorkspaces,
  findTaskHubWorkspace,
  openTaskHubWorkspace,
  taskHubWorkspaceOf
} from '@/lib/taskhub/taskhub-workspace'
import {
  sameTaskHubWorkspace,
  type TaskHubWorkspaceBinding
} from '../../../../../shared/taskhub/taskhub-binding'
import { taskHubError } from './taskhub-resource'

export function TaskHubWorkspaceBindingPanel({
  accountId,
  taskId,
  binding
}: {
  accountId: string
  taskId: string
  binding: TaskHubWorkspaceBinding | null
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [saving, setSaving] = useState(false)
  const current = findTaskHubWorkspace(binding)
  const choices = open
    ? allTaskHubWorkspaces()
        .map((workspace) => {
          const target = taskHubWorkspaceOf(workspace)
          return { workspace, target, key: JSON.stringify([target.hostId, target.workspaceId]) }
        })
        .filter(
          ({ workspace, target }) =>
            !sameTaskHubWorkspace(target, binding) &&
            `${workspace.displayName} ${workspace.path}`
              .toLowerCase()
              .includes(query.trim().toLowerCase())
        )
    : []
  const selectedTarget = choices.find(({ key }) => key === selected)?.target
  const save = async (target: TaskHubWorkspaceBinding | null): Promise<void> => {
    setSaving(true)
    try {
      const result = await window.api?.taskHub?.changeTaskWorkspace(
        { accountId, taskId },
        target,
        binding
      )
      if (result?.ok) {
        setOpen(false)
      } else {
        toast.error(taskHubError(t, result?.error ?? 'request-failed'))
      }
    } catch {
      toast.error(taskHubError(t, 'request-failed'))
    } finally {
      setSaving(false)
    }
  }
  const label = binding
    ? t('taskHub.changeTaskWorkspace', 'Change task workspace')
    : t('taskHub.bindTaskWorkspace', 'Bind task workspace')
  return (
    <section className="space-y-2 rounded-md border border-border p-3 text-sm">
      <h3 className="font-medium">{t('taskHub.taskWorkspace', 'Task workspace')}</h3>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 break-words text-xs text-muted-foreground">
          {current?.displayName ??
            (binding
              ? t('taskHub.workspaceUnavailable', 'Task workspace is unavailable.')
              : t('taskHub.noTaskWorkspace', 'No workspace linked'))}
        </p>
        <div className="flex flex-wrap gap-2">
          {binding ? (
            <Button size="sm" variant="secondary" onClick={() => openTaskHubWorkspace(binding)}>
              {t('taskHub.openTaskWorkspace', 'Open task workspace')}
            </Button>
          ) : null}
          <Dialog
            open={open}
            onOpenChange={(next) => {
              if (!saving) {
                setOpen(next)
                setQuery('')
                setSelected('')
              }
            }}
          >
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" disabled={saving}>
                {label}
              </Button>
            </DialogTrigger>
            <DialogContent size="form" scrollable busy={saving}>
              <DialogHeader>
                <DialogTitle>{label}</DialogTitle>
                <DialogDescription>
                  {t('taskHub.chooseTaskWorkspaceHelp', 'Select an existing Orca workspace.')}
                </DialogDescription>
              </DialogHeader>
              <Input
                aria-label={t('taskHub.searchWorkspaces', 'Search workspaces')}
                placeholder={t('taskHub.searchWorkspaces', 'Search workspaces')}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setSelected('')
                }}
              />
              <div className="scrollbar-sleek max-h-64 overflow-y-auto rounded-md border border-border p-1">
                {choices.length > 0 ? (
                  <RadioGroup
                    layout="rows"
                    value={selected}
                    onValueChange={setSelected}
                    disabled={saving}
                    aria-label={label}
                  >
                    {choices.map(({ workspace, key }) => (
                      <RadioGroupItemSlot key={key} value={key}>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-auto min-h-10 w-full justify-start"
                        >
                          <span className="grid min-w-0 flex-1 text-left">
                            <span className="truncate">{workspace.displayName}</span>
                            <span className="truncate text-xs text-muted-foreground">
                              {workspace.path}
                            </span>
                          </span>
                        </Button>
                      </RadioGroupItemSlot>
                    ))}
                  </RadioGroup>
                ) : (
                  <p className="px-3 py-2 text-muted-foreground">
                    {t('taskHub.noMatchingWorkspace', 'No matching Orca workspace.')}
                  </p>
                )}
              </div>
              <DialogFooter>
                <Button variant="ghost" disabled={saving} onClick={() => setOpen(false)}>
                  {t('taskHub.bindingCancel', 'Cancel')}
                </Button>
                <Button
                  disabled={!selectedTarget || saving}
                  onClick={() => selectedTarget && void save(selectedTarget)}
                >
                  {t('taskHub.saveBinding', 'Save binding')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          {binding ? (
            <Button size="sm" variant="ghost" disabled={saving} onClick={() => void save(null)}>
              {t('taskHub.unbindConversation', 'Unbind')}
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
