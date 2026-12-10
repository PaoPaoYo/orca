import { readFile } from 'node:fs/promises'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { readInjectedAgentSessionId } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { getCallerWorkspaceIds } from '../workspace-selection/caller-host-worktree-selection'
import {
  getRequiredWorktreeSelector,
  resolveCurrentWorktreeSelector
} from '../workspace-selection/workspace-selector'
import { isFloatingWorkspaceId } from '../../shared/workspace/identity/floating-workspace-worktree'
import type { TaskHubConversationKind } from '../../shared/taskhub/taskhub-binding'

function changeBinding(remove: boolean): CommandHandler {
  return async ({ client, cwd, flags, json }) => {
    const taskId = getRequiredStringFlag(flags, 'task-id')
    const kind = getOptionalStringFlag(flags, 'kind')
    if (kind !== undefined && kind !== 'task' && kind !== 'review') {
      throw new RuntimeClientError('invalid_argument', '--kind must be task or review')
    }
    const orcaSessionId = readInjectedAgentSessionId()
    const paneKey = process.env.ORCA_PANE_KEY
    const codexThreadId = process.env.CODEX_THREAD_ID
    let worktree: string | undefined
    if (flags.has('worktree')) {
      if (kind === 'review') {
        throw new RuntimeClientError(
          'invalid_argument',
          '--worktree is only for task workspace bindings'
        )
      }
      worktree = await getRequiredWorktreeSelector(flags, 'worktree', cwd, client)
    } else if (!orcaSessionId && (kind === 'task' || (!kind && !paneKey && !codexThreadId))) {
      const workspaceId = client.isRemote
        ? undefined
        : getCallerWorkspaceIds().find((id) => !isFloatingWorkspaceId(id))
      worktree = workspaceId
        ? `id:${workspaceId}`
        : await resolveCurrentWorktreeSelector(cwd, client, 'current')
    }
    const method = remove ? 'taskhub.unbindConversation' : 'taskhub.bindConversation'
    const receipt = await client.call<{ kind: TaskHubConversationKind }>(method, {
      taskId,
      ...(worktree ? { kind: 'task', worktree } : { kind, orcaSessionId, paneKey, codexThreadId })
    })
    printResult(receipt, json, ({ kind: boundKind }) => {
      const target = boundKind === 'review' ? 'review conversation' : 'workspace'
      return remove ? `TaskHub ${target} detached.` : `Orca ${target} linked to TaskHub task.`
    })
  }
}

export const TASKHUB_HANDLERS: Record<string, CommandHandler> = {
  'taskhub bind': changeBinding(false),
  'taskhub unbind': changeBinding(true),
  'taskhub propose-review': async ({ client, flags, json }) => {
    const taskId = getRequiredStringFlag(flags, 'task-id')
    const sessionId = readInjectedAgentSessionId()
    if (!sessionId) {
      throw new Error(
        'Open this task from OrcaTaskHub with Review with AI before preparing a decision.'
      )
    }
    const file = getRequiredStringFlag(flags, 'file')
    const decision: unknown = JSON.parse(await readFile(file, 'utf8'))
    const receipt = await client.call('taskhub.proposeReview', { taskId, sessionId, decision })
    printResult(
      receipt,
      json,
      () => 'Review recommendation is ready for user confirmation in TaskHub details.'
    )
  },
  'taskhub refresh': async ({ client, json }) => {
    const receipt = await client.call<{ revision: string }>('taskhub.refresh')
    printResult(receipt, json, () => 'TaskHub views notified.')
  }
}
