import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import { activateAndRevealWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import {
  getWorktreeExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { folderWorkspaceToWorktree } from '../../../../shared/folder-workspaces/folder-workspace-worktree'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  sameTaskHubWorkspace,
  type TaskHubWorkspaceBinding
} from '../../../../shared/taskhub/taskhub-binding'
import type { Worktree } from '../../../../shared/worktree/types'

export function allTaskHubWorkspaces(): Worktree[] {
  const state = useAppStore.getState()
  return [...state.allWorktrees(), ...selectFolderWorkspaces(state).map(folderWorkspaceToWorktree)]
}

export function taskHubWorkspaceOf(workspace: Worktree): {
  workspaceId: string
  hostId: ExecutionHostId
} {
  const state = useAppStore.getState()
  return {
    workspaceId: workspace.id,
    hostId: getWorktreeExecutionHostId(
      workspace,
      state.repos.find((repo) => repo.id === workspace.repoId)
    )
  }
}

export function findTaskHubWorkspace(
  binding: TaskHubWorkspaceBinding | null
): Worktree | undefined {
  return binding
    ? allTaskHubWorkspaces().find((workspace) =>
        sameTaskHubWorkspace(binding, taskHubWorkspaceOf(workspace))
      )
    : undefined
}

export function openTaskHubWorkspace(binding: TaskHubWorkspaceBinding): void {
  const workspace = findTaskHubWorkspace(binding)
  if (workspace) {
    const outcome = activateAndRevealWorkspaceWithOutcome(workspace.id, {
      executionHostId: taskHubWorkspaceOf(workspace).hostId,
      showWorkspaceList: true
    })
    if (!('refused' in outcome) || outcome.refused.failureNotified) {
      return
    }
  }
  toast.error(translate('taskHub.workspaceUnavailable', 'Task workspace is unavailable.'))
}
