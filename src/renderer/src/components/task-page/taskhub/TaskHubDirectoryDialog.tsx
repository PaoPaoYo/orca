import { useId, useState } from 'react'
import { FolderOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import type {
  TaskHubFailure,
  TaskHubResult,
  TaskHubWorkspace
} from '../../../../../shared/taskhub/taskhub-types'
import { taskHubError } from './taskhub-resource'

export function TaskHubDirectoryDialog({
  workspace,
  pending,
  onPendingChange,
  save,
  onSaved
}: {
  workspace: TaskHubWorkspace
  pending: boolean
  onPendingChange: (pending: boolean) => void
  save: (directory: string | null) => Promise<TaskHubResult<TaskHubWorkspace> | undefined>
  onSaved: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const inputId = useId()
  const errorId = useId()
  const [directory, setDirectory] = useState(workspace.directory ?? '')
  const [browsing, setBrowsing] = useState(false)
  const [error, setError] = useState<TaskHubFailure | 'browse-failed' | null>(null)
  const busy = pending || browsing
  const browse = async (): Promise<void> => {
    if (busy) {
      return
    }
    setBrowsing(true)
    onPendingChange(true)
    setError(null)
    try {
      const selected = await window.api.shell.pickDirectory({
        defaultPath: directory || workspace.suggestedDirectory || undefined
      })
      if (selected) {
        setDirectory(selected)
      }
    } catch {
      setError('browse-failed')
    } finally {
      setBrowsing(false)
      onPendingChange(false)
    }
  }
  const submit = async (value: string | null): Promise<void> => {
    if (busy) {
      return
    }
    onPendingChange(true)
    setError(null)
    try {
      const saved = await save(value)
      if (saved?.ok) {
        onSaved()
      } else {
        setError(saved?.error ?? 'request-failed')
      }
    } catch {
      setError('request-failed')
    } finally {
      onPendingChange(false)
    }
  }

  const errorMessage =
    error === 'request-failed'
      ? t(
          'taskHub.saveDirectoryFailed',
          'Could not save the directory. Check that it exists on this device and try again.'
        )
      : error === 'browse-failed'
        ? t('taskHub.browseDirectoryFailed', 'Could not open the folder picker.')
        : error
          ? taskHubError(t, error)
          : null

  return (
    <DialogContent size="form" scrollable busy={busy}>
      <DialogHeader>
        <DialogTitle>{t('taskHub.chooseTaskDirectoryTitle', 'Choose task directory')}</DialogTitle>
        <DialogDescription>
          {t(
            'taskHub.chooseTaskDirectoryDescription',
            'Set the local directory Orca uses when opening this task.'
          )}
        </DialogDescription>
      </DialogHeader>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (directory.trim() && directory !== workspace.directory) {
            void submit(directory)
          }
        }}
        className="space-y-3"
      >
        <div className="space-y-1.5">
          <Label htmlFor={inputId}>{t('taskHub.directoryPath', 'Directory path')}</Label>
          <div className="flex flex-wrap gap-2">
            <div className="min-w-0 flex-1">
              <Input
                id={inputId}
                value={directory}
                disabled={busy}
                aria-invalid={error === 'request-failed' || undefined}
                aria-describedby={errorMessage ? errorId : undefined}
                onChange={(event) => {
                  setDirectory(event.target.value)
                  setError(null)
                }}
              />
            </div>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void browse()}>
              <FolderOpen aria-hidden="true" />
              {t('taskHub.browseDirectory', 'Browse…')}
            </Button>
          </div>
        </div>
        {workspace.suggestedDirectory ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
            <div className="min-w-0 space-y-0.5 text-xs text-muted-foreground">
              <div>
                {t('taskHub.suggestedDirectory', 'Suggested directory from this project or asset')}
              </div>
              <code className="break-all">{workspace.suggestedDirectory}</code>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => {
                setDirectory(workspace.suggestedDirectory ?? '')
                setError(null)
              }}
            >
              {t('taskHub.useSuggestedDirectory', 'Use suggestion')}
            </Button>
          </div>
        ) : null}
        {errorMessage ? (
          <p id={errorId} role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        ) : null}
        <DialogFooter
          start={
            workspace.directory ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void submit(null)}
              >
                {t('taskHub.removeDirectory', 'Clear saved directory')}
              </Button>
            ) : undefined
          }
        >
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={busy}>
              {t('taskHub.bindingCancel', 'Cancel')}
            </Button>
          </DialogClose>
          <Button
            type="submit"
            disabled={busy || !directory.trim() || directory === workspace.directory}
          >
            {t('taskHub.saveDirectory', 'Save directory')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
