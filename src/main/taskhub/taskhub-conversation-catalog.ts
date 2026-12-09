import {
  chatPaneKey,
  chatPaneKeySessionId
} from '../../shared/agent-session/view/chat-pane-address'
import type { AgentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import type { TaskHubBinding } from '../../shared/taskhub/taskhub-binding'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'

export function nativeTaskHubConversation(session: AgentSessionConversationView): TaskHubBinding {
  return {
    paneKey: chatPaneKey(session.sessionId),
    workspaceId: session.location.workspaceId,
    hostId: session.location.executionHostId,
    sessionId: session.sessionId,
    agent: session.provider,
    title: session.conversationName || session.provider
  }
}

export async function listTaskHubConversations(runtime: OrcaRuntimeService) {
  const store = await runtime.openAgentSessionRecordStore()
  return store
    .listConversations()
    .filter(({ neverStarted, location }) => !neverStarted && location.executionHostId === 'local')
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(nativeTaskHubConversation)
}

export async function verifyTaskHubConversation(
  binding: TaskHubBinding,
  runtime: OrcaRuntimeService
): Promise<TaskHubBinding | null> {
  const nativeId = chatPaneKeySessionId(binding.paneKey)
  if (binding.hostId !== 'local' || !nativeId) {
    return binding
  }
  const store = await runtime.openAgentSessionRecordStore()
  const session = store.getConversation(nativeId)
  return session?.location.executionHostId === 'local' && !session.neverStarted
    ? nativeTaskHubConversation(session)
    : null
}
