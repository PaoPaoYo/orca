import {
  chatPaneKey,
  chatPaneKeySessionId
} from '../../../../../../shared/agent-session/view/structured-agent-session-projection'
import {
  sameTaskHubConversation,
  type TaskHubBinding
} from '../../../../../../shared/taskhub/taskhub-binding'
import type { RpcContext } from '../../../core'
import type { TaskHubConversationParams } from '../../../../../../shared/rpc-contract/taskhub/taskhub-params'
import type { z } from 'zod'
import { readTaskHub } from '../../../../../taskhub/taskhub-cli'
import {
  parseTaskHubDetail,
  parseTaskHubWorkbenchAccount
} from '../../../../../taskhub/taskhub-data'
import {
  saveTaskHubBinding,
  taskHubBindingForTask,
  taskHubCodexThread
} from '../../../../../taskhub/taskhub-binding-authority'
import { publishTaskHubRefresh } from '../../../../../taskhub/taskhub-refresh'

type ConversationInput = z.infer<typeof TaskHubConversationParams>

export function requireTaskHubOwner({ callerScope, plugin }: RpcContext): void {
  if ((callerScope && callerScope.kind !== 'owner') || plugin) {
    throw new Error('TaskHub requires the local Orca profile.')
  }
}

function localConversation(params: ConversationInput, { runtime }: RpcContext): TaskHubBinding {
  const paneKey = params.orcaSessionId ? chatPaneKey(params.orcaSessionId) : params.paneKey
  const rows = paneKey
    ? runtime.getAgentStatusRowsForPane(paneKey)
    : params.codexThreadId
      ? runtime.getAgentRowsForProviderSession('codex', {
          key: 'session_id',
          id: params.codexThreadId
        })
      : []
  const candidates = rows.filter(
    (row) =>
      row.worktreeId &&
      !row.connectionId &&
      row.executionHost !== 'shared' &&
      !row.providerSessionOnly &&
      (!params.codexThreadId || row.providerSession?.id === params.codexThreadId) &&
      (params.orcaSessionId ? row.structuredHost === 'owned' : Boolean(row.providerSession?.id))
  )
  const keySet = new Set(candidates.map((row) => row.paneKey))
  const row = candidates.toSorted((a, b) => b.receivedAt - a.receivedAt)[0]
  if (keySet.size !== 1 || !row?.worktreeId) {
    throw new Error(
      'Orca could not verify one current conversation. Run this from an active Orca agent session.'
    )
  }
  if (!row.structuredHost) {
    const terminal = runtime.getTerminalHandleForPaneKey(row.paneKey)
    if (!terminal || runtime.getLiveTerminalPaneKey(terminal) !== row.paneKey) {
      throw new Error('The terminal conversation is no longer active.')
    }
  }
  return {
    paneKey: row.paneKey,
    workspaceId: row.worktreeId,
    hostId: 'local',
    title: row.agentType || 'Conversation',
    sessionId:
      chatPaneKeySessionId(row.paneKey) ?? row.providerSession?.id ?? row.orcaSessionId ?? null
  }
}

export async function changeTaskHubConversation(
  params: ConversationInput,
  ctx: RpcContext,
  remove: boolean
) {
  requireTaskHubOwner(ctx)
  const binding = localConversation(params, ctx)
  const account = await readTaskHub(['workbench', 'me'], parseTaskHubWorkbenchAccount)
  if (!account.ok) {
    throw new Error(`Could not verify TaskHub account (${account.error}).`)
  }
  const { accountId, tasks } = account.data
  if (!tasks.some((task) => task.id === params.taskId)) {
    const task = await readTaskHub(['task', 'show', '--id', params.taskId], (value) =>
      parseTaskHubDetail(value, params.taskId)
    )
    if (!task.ok) {
      throw new Error('Could not verify this TaskHub task.')
    }
  }
  const current = await taskHubBindingForTask(accountId, params.taskId)
  const matches = current?.codexThreadId
    ? current.codexThreadId === (await taskHubCodexThread(binding, ctx.runtime))
    : current && sameTaskHubConversation(current, binding)
  if (current && !matches) {
    throw new Error(
      'This task is linked to a different conversation. Change the binding from the task detail.'
    )
  }
  if (!remove || current !== null) {
    const saved = await saveTaskHubBinding({
      accountId,
      taskId: params.taskId,
      desired: remove ? null : binding,
      expected: current,
      runtime: ctx.runtime
    })
    if (!saved) {
      throw new Error('The conversation binding changed. Re-open the task and retry.')
    }
    await publishTaskHubRefresh().catch(() => {})
  }
  return { taskId: params.taskId, binding: remove ? null : binding }
}
