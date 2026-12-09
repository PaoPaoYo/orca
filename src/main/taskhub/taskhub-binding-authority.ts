import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { chatPaneKeySessionId } from '../../shared/agent-session/view/chat-pane-address'
import { agentSessionProviderHandleChainHead } from '../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import { sameTaskHubConversation, type TaskHubBinding } from '../../shared/taskhub/taskhub-binding'
import { getTaskHubDevelopmentStore } from './taskhub-development-store'
import { openTaskHubCompanion, type CompanionConversation } from './taskhub-companion'

function pluginBinding(
  binding: CompanionConversation,
  local: TaskHubBinding | null | undefined
): TaskHubBinding {
  if (local?.codexThreadId === binding.threadId) {
    return { ...local, title: binding.title }
  }
  return {
    paneKey: `codex:${binding.threadId}`,
    workspaceId: 'codex',
    hostId: 'local',
    title: binding.title,
    sessionId: binding.threadId,
    codexThreadId: binding.threadId
  }
}

export async function taskHubBindings(accountId: string, taskIds: readonly string[]) {
  const local = await getTaskHubDevelopmentStore().bindings(accountId, taskIds)
  const shared = await openTaskHubCompanion(accountId)
    .then((companion) => companion?.bindings())
    .catch(() => undefined)
  if (!shared) {
    return local
  }
  return Object.fromEntries(
    taskIds.flatMap((taskId) => {
      const external = shared.get(taskId)
      if (external) {
        return [[taskId, pluginBinding(external, local[taskId])]]
      }
      const previous = local[taskId]
      return previous === undefined ? [] : [[taskId, previous?.codexThreadId ? null : previous]]
    })
  )
}

export async function taskHubBindingForTask(accountId: string, taskId: string) {
  const local = (await getTaskHubDevelopmentStore().bindings(accountId, [taskId]))[taskId] ?? null
  const companion = await openTaskHubCompanion(accountId)
  if (!companion) {
    return local
  }
  const external = await companion.binding(taskId)
  return external ? pluginBinding(external, local) : local?.codexThreadId ? null : local
}

export async function taskHubCodexThread(
  binding: TaskHubBinding,
  runtime: OrcaRuntimeService
): Promise<string | null> {
  if (binding.hostId !== 'local') {
    return null
  }
  const structuredId = chatPaneKeySessionId(binding.paneKey)
  if (structuredId) {
    const session = (await runtime.openAgentSessionRecordStore()).getConversation(structuredId)
    if (
      session?.location.workspaceId !== binding.workspaceId ||
      session.location.executionHostId !== 'local' ||
      session.provider !== 'codex'
    ) {
      return null
    }
    return agentSessionProviderHandleChainHead(session.providerHandleChain)?.handle.nativeId ?? null
  }
  return (
    runtime
      .getAgentStatusRowsForPane(binding.paneKey)
      .find(
        (row) =>
          row.agentType === 'codex' &&
          row.worktreeId === binding.workspaceId &&
          row.providerSession?.id === binding.sessionId &&
          !row.connectionId
      )?.providerSession?.id ?? null
  )
}

export async function saveTaskHubBinding(input: {
  accountId: string
  taskId: string
  desired: TaskHubBinding | null
  expected: TaskHubBinding | null
  runtime: OrcaRuntimeService
}): Promise<boolean> {
  const { accountId, taskId, desired, expected, runtime } = input
  const store = getTaskHubDevelopmentStore()
  const companion = await openTaskHubCompanion(accountId)
  if (!companion) {
    return expected?.codexThreadId ? false : store.saveBinding(accountId, taskId, desired, expected)
  }
  const external = await companion.binding(taskId)
  const expectedThread = expected
    ? (expected.codexThreadId ?? (await taskHubCodexThread(expected, runtime)))
    : null
  if (
    external?.threadId !== (expectedThread ?? undefined) &&
    (external || expected?.codexThreadId)
  ) {
    return false
  }
  const previous = (await store.bindings(accountId, [taskId]))[taskId] ?? null
  const desiredThread = desired ? await taskHubCodexThread(desired, runtime) : null
  if (desiredThread && desired) {
    const saved =
      external?.threadId === desiredThread ||
      (await companion.bind(taskId, desiredThread, desired.title, !external))
    if (saved) {
      await store.saveBinding(
        accountId,
        taskId,
        { ...desired, codexThreadId: desiredThread },
        previous
      )
    }
    return saved
  }
  if (external) {
    const removed = desired === null && (await companion.unbind(taskId, external.threadId))
    if (removed) {
      await store.saveBinding(accountId, taskId, null, previous)
    }
    return removed
  }
  if (expected && (!previous || !sameTaskHubConversation(previous, expected))) {
    return false
  }
  return store.saveBinding(accountId, taskId, desired, expected)
}
