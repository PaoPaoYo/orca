import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogTrigger } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { taskHubError } from './taskhub-resource'
import { TaskHubDirectoryDialog } from './TaskHubDirectoryDialog'
import type { TaskHubResult, TaskHubWorkspace } from '../../../../../shared/taskhub/taskhub-types'

export function TaskHubWorkspacePanel({
  result,
  save,
  refresh
}: {
  result?: TaskHubResult<TaskHubWorkspace>
  save: (directory: string | null) => Promise<TaskHubResult<TaskHubWorkspace> | undefined>
  refresh: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const workspace = result?.ok ? result.data : null

  return (
    <section className="space-y-2 rounded-md border border-border p-3 text-sm">
      <h3 className="font-medium">{t('taskHub.workspace', 'Task directory')}</h3>
      {!result ? (
        <p className="text-muted-foreground" role="status">
          {t('taskHub.loading', 'Loading TaskHub…')}
        </p>
      ) : null}
      {workspace?.directory ? (
        <p className="break-all font-mono text-xs">{workspace.directory}</p>
      ) : null}
      {workspace?.suggestedDirectory ? (
        <p className="break-all text-xs text-muted-foreground">
          {t('taskHub.suggestedDirectory', 'Suggested directory from this project or asset')}{' '}
          <code>{workspace.suggestedDirectory}</code>
        </p>
      ) : null}
      {result && !result.ok ? (
        <p role="status" className="text-muted-foreground">
          {taskHubError(t, result.error)}
        </p>
      ) : null}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next || !pending) {
            setOpen(next)
          }
        }}
      >
        <DialogTrigger asChild>
          <Button size="sm" variant="outline" disabled={!workspace}>
            {t('taskHub.chooseDirectory', 'Choose directory')}
          </Button>
        </DialogTrigger>
        {open && workspace ? (
          <TaskHubDirectoryDialog
            workspace={workspace}
            pending={pending}
            onPendingChange={setPending}
            save={save}
            onSaved={() => {
              setOpen(false)
              refresh()
            }}
          />
        ) : null}
      </Dialog>
    </section>
  )
}
