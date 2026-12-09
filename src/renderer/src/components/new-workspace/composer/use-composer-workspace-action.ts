import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { useAppStore } from '@/store/index'
import { useTranslate } from '@/i18n/use-translate'
import { quickWorkspacePickerInputs } from '@/lib/workspace/creation/quick-workspace-agent-selection'
import { formatWorkspaceCreateError } from '@/lib/workspace/creation/workspace-create-error-format'
import type { resolveAgentMenuSelection } from '@/lib/agent-session/launch/routing/agent-menu-selection'
import type {
  AgentPickerDraft,
  AgentPickerEntry
} from '../../../../../shared/agent-launch/picker/agent-launch-picker'
import type { ComposerModalData } from './composer-modal-data'

export function useComposerWorkspaceAction({
  modalData,
  cardProps,
  onClose,
  isSubmissionCancelled,
  pickerDraft,
  pickerEntry,
  launchSelection
}: {
  modalData: ComposerModalData
  cardProps: { repoId: string; creating: boolean }
  onClose: () => void
  isSubmissionCancelled: () => boolean
  pickerDraft?: AgentPickerDraft
  pickerEntry?: AgentPickerEntry
  launchSelection: ReturnType<typeof resolveAgentMenuSelection>
}) {
  const t = useTranslate()
  const workspaceAction = modalData.workspaceAction
  const [launchingExisting, setLaunchingExisting] = useState(false)
  const [selectedExistingId, setSelectedExistingId] = useState<string>()
  const actionReady =
    !workspaceAction ||
    (launchSelection.choice?.route === 'structured-native-chat' &&
      launchSelection.choice.executionHostId === 'local')
  const existingWorkspaces = workspaceAction?.existingWorkspaces?.filter(
    (workspace) => workspace.repoId === cardProps.repoId
  )
  const preferred = workspaceAction?.existingWorkspace
  const existingWorkspace =
    existingWorkspaces?.find(({ id }) => id === selectedExistingId) ??
    (preferred?.repoId === cardProps.repoId || workspaceAction?.useExistingOnly
      ? preferred
      : existingWorkspaces?.[0])
  const reuseWorkspace =
    existingWorkspace &&
    (workspaceAction?.useExistingOnly || existingWorkspace.repoId === cardProps.repoId)
  const actionDisabled = !actionReady || launchingExisting

  const runWorkspaceAction = useCallback(
    async (worktreeId: string): Promise<void> => {
      if (!workspaceAction) {
        return
      }
      const { launchInputs } = quickWorkspacePickerInputs(
        pickerDraft,
        pickerEntry,
        launchSelection.choice?.executionHostId
      )
      await workspaceAction.run(
        worktreeId,
        launchInputs?.chatSessionOptions ?? launchInputs?.sessionOptions ?? {}
      )
    },
    [workspaceAction, pickerDraft, pickerEntry, launchSelection.choice?.executionHostId]
  )
  const startInExistingWorkspace = async (): Promise<void> => {
    if (!reuseWorkspace || actionDisabled || !launchSelection.ready || cardProps.creating) {
      return
    }
    setLaunchingExisting(true)
    try {
      await runWorkspaceAction(existingWorkspace.id)
      if (!isSubmissionCancelled() && useAppStore.getState().modalData === modalData) {
        onClose()
      }
    } catch (error) {
      toast.error(formatWorkspaceCreateError(error).message)
    }
    setLaunchingExisting(false)
  }

  const startAfterCreate = useCallback(
    async (worktreeId: string): Promise<void> => {
      try {
        await runWorkspaceAction(worktreeId)
      } catch (error) {
        toast.error(formatWorkspaceCreateError(error).message)
      }
    },
    [runWorkspaceAction]
  )
  return {
    actionDisabled,
    startAfterCreate,
    startInExistingWorkspace,
    launchingExisting,
    existingWorkspaces,
    existingWorkspace,
    setSelectedExistingId,
    existingWorkspaceAction:
      reuseWorkspace && existingWorkspace && !workspaceAction?.useExistingOnly
        ? {
            label: t('taskHub.useExistingWorkspace', 'Use {{workspace}}', {
              workspace: existingWorkspace.label
            }),
            disabled: actionDisabled || !launchSelection.ready || cardProps.creating,
            run: () => void startInExistingWorkspace()
          }
        : undefined
  }
}
