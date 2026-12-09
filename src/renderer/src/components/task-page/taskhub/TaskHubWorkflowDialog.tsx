import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { getWorktreeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { TaskHubBinding } from '../../../../../shared/taskhub/taskhub-binding'
import type { TaskHubDetail } from '../../../../../shared/taskhub/taskhub-types'
import {
  launchTaskHubWorkflow,
  type TaskHubWorkflowMode
} from '@/lib/taskhub/taskhub-workflow-launch'

export function TaskHubWorkflowDialog({
  accountId,
  task,
  binding,
  directory,
  mode,
  onClose
}: {
  accountId: string
  task: TaskHubDetail
  binding: TaskHubBinding | null
  directory: string | null
  mode: TaskHubWorkflowMode
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [{ activeWorkspaceId, workspaces }] = useState(() => {
    const state = useAppStore.getState()
    return {
      activeWorkspaceId: state.activeWorktreeId,
      workspaces: state.allWorktrees().filter(
        (workspace) =>
          getWorktreeExecutionHostId(
            workspace,
            state.repos.find((repo) => repo.id === workspace.repoId)
          ) === 'local'
      )
    }
  })
  const [workspaceId, setWorkspaceId] = useState(() => {
    if (directory) {
      return workspaces.find((workspace) => workspace.path === directory)?.id ?? ''
    }
    return (
      workspaces.find((workspace) => workspace.id === binding?.workspaceId)?.id ??
      workspaces.find((workspace) => workspace.id === activeWorkspaceId)?.id ??
      ''
    )
  })
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const title =
    mode === 'plan'
      ? t('taskHub.planAction', 'Plan with AI')
      : t('taskHub.reviewAction', 'Review with AI')
  const open = (): void => {
    setError('')
    setWorking(true)
    void launchTaskHubWorkflow({ accountId, task, binding, workspaceId, mode })
      .then(onClose)
      .catch((error: unknown) => {
        setError(
          error instanceof Error
            ? error.message
            : t(
                'taskHub.workflowError',
                'Could not open the TaskHub workflow in an Orca Codex chat.'
              )
        )
      })
      .finally(() => setWorking(false))
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !working) {
          onClose()
        }
      }}
    >
      <DialogContent surface="security">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {mode === 'plan'
              ? t(
                  'taskHub.planDescription',
                  'Link the new conversation to this task, start it on TaskHub if needed, and send the planning prompt in Codex Plan mode.'
                )
              : t(
                  'taskHub.reviewDescription',
                  'Open a Codex session to check delivery and recommend an outcome. Confirm that outcome before it is submitted.'
                )}
          </DialogDescription>
        </DialogHeader>
        <Select value={workspaceId} onValueChange={setWorkspaceId} disabled={working}>
          <SelectTrigger aria-label={t('taskHub.workflowWorkspace', 'Orca workspace')}>
            <SelectValue placeholder={t('taskHub.workflowWorkspace', 'Orca workspace')} />
          </SelectTrigger>
          <SelectContent>
            {workspaces.map((workspace) => (
              <SelectItem key={workspace.id} value={workspace.id}>
                {workspace.displayName} · {workspace.path}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!workspaces.length ? (
          <p className="text-sm text-muted-foreground">
            {t('taskHub.workflowNoWorkspace', 'Add a local workspace in Orca to open this task.')}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" disabled={working} onClick={onClose}>
            {t('taskHub.bindingCancel', 'Cancel')}
          </Button>
          <Button disabled={!workspaceId || working} onClick={open}>
            {working ? t('taskHub.loading', 'Loading TaskHub…') : title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
