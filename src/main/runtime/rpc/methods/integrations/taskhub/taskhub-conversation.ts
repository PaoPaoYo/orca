import { agentSessionProviderHandleChainHead } from '../../../../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import { chatPaneKeySessionId } from '../../../../../../shared/agent-session/view/chat-pane-address'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import { isFloatingWorkspaceId } from '../../../../../../shared/workspace/identity/floating-workspace-worktree'
import {
  sameTaskHubConversation,
  sameTaskHubWorkspace,
  taskHubWorkspaceBinding,
  type TaskHubBinding,
  type TaskHubWorkspaceBinding
} from '../../../../../../shared/taskhub/taskhub-binding'
import type { RpcContext } from '../../../core'
import type { TaskHubConversationParams } from '../../../../../../shared/rpc-contract/taskhub/taskhub-params'
import type { z } from 'zod'
import { readTaskHub } from '../../../../../taskhub/taskhub-cli'
import {
  parseTaskHubDetail,
  parseTaskHubWorkbenchAccount
} from '../../../../../taskhub/taskhub-data'
import { getTaskHubDevelopmentStore } from '../../../../../taskhub/taskhub-development-store'
import { nativeTaskHubConversation } from '../../../../../taskhub/taskhub-conversation-catalog'
import { publishTaskHubRefresh } from '../../../../../taskhub/taskhub-refresh'

type ConversationInput = z.infer<typeof TaskHubConversationParams>

export function requireTaskHubOwner({ callerScope, plugin }: RpcContext): void {
  if ((callerScope && callerScope.kind !== 'owner') || plugin) {
    throw new Error('TaskHub requires the local Orca profile.')
  }
}

async function localConversation(
  params: ConversationInput,
  { runtime }: RpcContext
): Promise<TaskHubBinding> {
  if (params.orcaSessionId) {
    const session = (await runtime.openAgentSessionRecordStore()).getConversation(
      params.orcaSessionId
    )
    const handle = session
      ? agentSessionProviderHandleChainHead(session.providerHandleChain)?.handle
      : undefined
    if (
      !session ||
      session.location.executionHostId !== 'local' ||
      (!handle && params.kind !== 'task') ||
      (session.provider === 'codex' &&
        handle &&
        params.codexThreadId &&
        handle.nativeId !== params.codexThreadId)
    ) {
      throw new Error('Orca could not verify the current native chat conversation.')
    }
    return nativeTaskHubConversation(session)
  }
  const paneKey = params.paneKey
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
      (paneKey || !params.codexThreadId || row.providerSession?.id === params.codexThreadId) &&
      Boolean(row.providerSession?.id || row.orcaSessionId)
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
    ...(row.agentType ? { agent: row.agentType } : {}),
    sessionId:
      chatPaneKeySessionId(row.paneKey) ?? row.providerSession?.id ?? row.orcaSessionId ?? null
  }
}

async function managedWorkspaceBinding(
  selector: string,
  { runtime }: RpcContext
): Promise<TaskHubWorkspaceBinding> {
  const workspace = await runtime.showManagedWorktree(selector, undefined, { matchFolders: true })
  return { workspaceId: workspace.id, hostId: workspace.hostId ?? LOCAL_EXECUTION_HOST_ID }
}

export async function changeTaskHubConversation(
  params: ConversationInput,
  ctx: RpcContext,
  remove: boolean
) {
  requireTaskHubOwner(ctx)
  if (params.worktree && params.kind === 'review') {
    throw new Error('Review bindings require a verified Orca conversation.')
  }
  let conversation: TaskHubBinding | null = null
  let workspaceBinding: TaskHubWorkspaceBinding
  if (params.worktree) {
    workspaceBinding = await managedWorkspaceBinding(params.worktree, ctx)
  } else {
    conversation = await localConversation(params, ctx)
    workspaceBinding = taskHubWorkspaceBinding(conversation)
  }
  const binding = conversation ?? workspaceBinding
  if (
    isFloatingWorkspaceId(workspaceBinding.workspaceId) &&
    (params.worktree || params.kind === 'task')
  ) {
    throw new Error('Choose a managed Orca workspace with --worktree.')
  }
  const account = await readTaskHub(['workbench', 'me'], parseTaskHubWorkbenchAccount)
  if (!account.ok) {
    throw new Error(`Could not verify TaskHub account (${account.error}).`)
  }
  const { accountId, tasks } = account.data
  const store = getTaskHubDevelopmentStore()
  const links = (await store.conversationLinks(accountId, [params.taskId]))[params.taskId]
  const kind =
    params.kind ??
    (conversation && links?.review && sameTaskHubConversation(links.review, conversation)
      ? 'review'
      : 'task')
  const reviewBinding = kind === 'review' ? conversation : null
  if (kind === 'review' || !tasks.some((task) => task.id === params.taskId)) {
    const task = await readTaskHub(['task', 'show', '--id', params.taskId], (value) =>
      parseTaskHubDetail(value, params.taskId)
    )
    if (!task.ok || (!remove && kind === 'review' && task.data.reviewerId !== accountId)) {
      throw new Error('Could not verify the TaskHub task or its reviewer.')
    }
  }
  const current = kind === 'review' ? (links?.review ?? null) : (links?.workspace ?? null)
  const matches = reviewBinding
    ? links?.review && sameTaskHubConversation(links.review, reviewBinding)
    : sameTaskHubWorkspace(links?.workspace ?? null, workspaceBinding)
  if (current && !matches) {
    if (remove) {
      return { taskId: params.taskId, kind, binding: null }
    }
    const target = kind === 'review' ? 'review conversation' : 'workspace'
    throw new Error(
      `This TaskHub task already has a different ${target}. Change it from task details.`
    )
  }
  const saved =
    kind === 'review'
      ? await store.changeConversation(
          accountId,
          params.taskId,
          'review',
          remove ? null : reviewBinding,
          links?.review ?? null
        )
      : await store.changeTaskWorkspace(
          accountId,
          params.taskId,
          remove ? null : workspaceBinding,
          links?.workspace ?? null
        )
  if (!saved) {
    throw new Error('The TaskHub binding changed. Re-open the task and retry.')
  }
  await publishTaskHubRefresh().catch(() => {})
  return { taskId: params.taskId, kind, binding: remove ? null : binding }
}
