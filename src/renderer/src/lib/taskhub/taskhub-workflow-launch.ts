import { activateStructuredAgentSessionById } from '@/lib/agent-session/structured-agent-session-tab-activation'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { useAppStore } from '@/store'
import type { ComposerModalData } from '@/components/new-workspace/composer/composer-modal-data'
import { getWorktreeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { beginStructuredAgentSessionProvisionalLaunch } from '@/lib/agent-session/structured-agent-session-provisional-tab'
import { planAgentSessionLaunch } from '@/lib/agent-session/launch/routing/agent-session-launch-plan'
import { sendStructuredAgentSessionMessage } from '@/components/native-chat/session/structured/delivery/structured-agent-session-message-sender'
import { workspaceKindForWorktreeId } from '../../../../shared/agent-launch/contracts/workspace-launch-kind'
import { buildContainedLinkedContextBlock } from '@/lib/work-items/linked-work-item-context'
import { taskHubTaskUrl, type TaskHubDetail } from '../../../../shared/taskhub/taskhub-types'
import type { TaskHubWorkspaceBinding } from '../../../../shared/taskhub/taskhub-binding'
import { allTaskHubWorkspaces, findTaskHubWorkspace } from './taskhub-workspace'
import { toast } from 'sonner'
import { readTaskHubPrompts } from './taskhub-prompts'
import { translate } from '@/i18n/i18n'

export type TaskHubWorkflowMode = 'plan' | 'review'

function workflowPrompt(task: TaskHubDetail, mode: TaskHubWorkflowMode): string {
  const context = buildContainedLinkedContextBlock({
    provider: 'taskhub',
    version: 1,
    renderedText: [
      task.code,
      task.title,
      taskHubTaskUrl(task.id),
      task.description,
      task.acceptanceCriteria,
      ...task.checklist.map((item) => `${item.status} ${item.title}`)
    ]
      .filter(Boolean)
      .join('\n')
  })
  const taskId = JSON.stringify(task.id)
  const lead =
    mode === 'plan'
      ? `Plan TaskHub task ${taskId}. Verify the current Orca workspace is linked with orca taskhub bind ${taskId} --kind task --json, then check the latest task with the TaskHub CLI, read the workspace and verify dependencies before giving a concrete execution plan. Stop after proposing the plan.`
      : `Review TaskHub task ${taskId}. Read the TaskHub skill and use taskhub task acceptance-context with the exact task ID. Verify my reviewer identity and the pending closure. Inspect available delivery, checklist, verification, and evidence. Prepare a JSON decision with result accepted or rejected and a precise comment. Rejections also need rejectType, affectedChecklistItems (each with checklistItemId, status, reason), and remediation from the verified evidence. Present the proposed decision in this chat and call orca taskhub propose-review ${taskId} --file <decision.json> to make it available in the task details too. After I explicitly confirm which decision to submit in this chat, recheck the current acceptance context, submit the confirmed decision with the TaskHub CLI, verify the recorded result, and run orca taskhub refresh. If evidence cannot support either outcome, explain the gap without proposing a decision.`
  return [lead, readTaskHubPrompts()[mode], context].filter(Boolean).join('\n\n')
}

export function openTaskHubWorkflowComposer(input: {
  accountId: string
  task: TaskHubDetail
  binding: TaskHubWorkspaceBinding | null
  directory: string | null
  mode: TaskHubWorkflowMode
}): void {
  const state = useAppStore.getState()
  const localWorkspaces = allTaskHubWorkspaces().filter(
    (workspace) =>
      getWorktreeExecutionHostId(
        workspace,
        state.repos.find((repo) => repo.id === workspace.repoId)
      ) === 'local'
  )
  const bound = findTaskHubWorkspace(input.binding)
  if (input.binding && (!bound || input.binding.hostId !== 'local')) {
    toast.error(translate('taskHub.workspaceUnavailable', 'Task workspace is unavailable.'))
    return
  }
  const preferred =
    bound ??
    localWorkspaces.find((workspace) => workspace.path === input.directory) ??
    localWorkspaces.find((workspace) => workspace.id === state.activeWorktreeId) ??
    (localWorkspaces.length === 1 ? localWorkspaces[0] : undefined)
  const plan = input.mode === 'plan'
  const data: ComposerModalData = {
    prefilledName: `${input.task.code} ${input.task.title}`,
    initialRepoId: preferred?.repoId,
    telemetrySource: 'sidebar',
    workspaceAction: {
      title: plan
        ? translate('taskHub.planAction', 'Plan with AI')
        : translate('taskHub.reviewAction', 'Review with AI'),
      description: plan
        ? translate(
            'taskHub.planDescription',
            'Link the selected workspace to this task and send the planning prompt in Codex Plan mode. Start the task on TaskHub if needed.'
          )
        : translate(
            'taskHub.reviewDescription',
            'Open a Codex session to check delivery and recommend an outcome. Confirm that outcome before it is submitted.'
          ),
      agent: 'codex',
      useExistingOnly: Boolean(bound),
      ...(bound
        ? {}
        : {
            existingWorkspaces: localWorkspaces.map(({ id, repoId, displayName, path }) => ({
              id,
              repoId,
              label: displayName,
              path
            }))
          }),
      ...(preferred
        ? {
            existingWorkspace: {
              id: preferred.id,
              repoId: preferred.repoId,
              label: preferred.displayName
            }
          }
        : {}),
      run: (workspaceId, options) => launchTaskHubWorkflow({ ...input, workspaceId, options })
    }
  }
  state.openModal('new-workspace-composer', data)
}

async function launchTaskHubWorkflow(input: {
  accountId: string
  task: TaskHubDetail
  workspaceId: string
  binding: TaskHubWorkspaceBinding | null
  mode: TaskHubWorkflowMode
  options: Readonly<Record<string, string>>
}): Promise<void> {
  const { task, mode, workspaceId } = input
  const chatOptions = { ...input.options, interactionMode: mode === 'plan' ? 'plan' : 'default' }
  const plan = planAgentSessionLaunch(useAppStore.getState(), {
    requestId: createNonSecureContextUuid(),
    agent: 'codex',
    requestedSurface: 'chat',
    workspace: { kind: workspaceKindForWorktreeId(workspaceId), worktreeId: workspaceId },
    chatLaunchOptions: chatOptions
  })
  const failure = () =>
    new Error(
      translate(
        'taskHub.workflowError',
        'Could not open the TaskHub workflow in an Orca Codex chat.'
      )
    )
  if (plan?.route !== 'structured-native-chat' || plan.executionHostId !== 'local') {
    throw failure()
  }
  const launch = beginStructuredAgentSessionProvisionalLaunch({
    plan,
    hooks: {},
    onHostDeclined: () => ({ opened: false })
  })
  const result = await launch?.settlement
  if (result?.kind !== 'structured') {
    throw failure()
  }
  const latest =
    mode === 'plan'
      ? await window.api.taskHub?.preparePlanningSession({
          accountId: input.accountId,
          taskId: task.id,
          workspaceId,
          sessionId: result.sessionId,
          expected: input.binding
        })
      : undefined
  if (mode === 'plan' && !latest?.ok) {
    throw new Error(
      translate(
        'taskHub.workflowPrepareError',
        'The chat opened, but TaskHub preparation could not be verified. Reopen the task detail before retrying.'
      )
    )
  }
  if (mode === 'review') {
    const review = await window.api.taskHub?.beginReview({
      accountId: input.accountId,
      taskId: task.id,
      workspaceId,
      sessionId: result.sessionId
    })
    if (!review?.ok) {
      throw new Error(
        translate(
          'taskHub.workflowPrepareError',
          'The chat opened, but TaskHub preparation could not be verified. Reopen the task detail before retrying.'
        )
      )
    }
  }
  const delivery = sendStructuredAgentSessionMessage({
    sessionId: result.sessionId,
    target: { kind: 'local' },
    text: workflowPrompt(latest?.ok ? latest.data : task, mode),
    selection: chatOptions,
    optionsAgent: 'codex'
  })
  if (!delivery || (await delivery.outcome) !== 'recorded') {
    throw failure()
  }
  if (activateAndRevealWorkspace(workspaceId, { executionHostId: 'local' }) !== false) {
    activateStructuredAgentSessionById({
      worktreeId: workspaceId,
      sessionId: result.sessionId,
      target: { kind: 'local' }
    })
  }
}
