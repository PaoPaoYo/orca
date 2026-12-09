import { chatPaneKeySessionId } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import { getWorktreeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type { TaskHubBinding } from '@/lib/taskhub/taskhub-local-state'

export function taskHubConversation(thread: AgentPaneThread): TaskHubBinding {
  const entry = thread.currentAgentEntry ?? thread.paneEntry ?? thread.latestEvent?.entry
  return {
    paneKey: thread.paneKey,
    workspaceId: thread.worktree.id,
    hostId: getWorktreeExecutionHostId(thread.worktree, thread.repo ?? undefined),
    title: thread.paneTitle,
    sessionId:
      chatPaneKeySessionId(thread.paneKey) ??
      entry?.providerSession?.id ??
      entry?.orcaSessionId ??
      null
  }
}

export function findTaskHubConversation(
  binding: TaskHubBinding | null,
  threads: readonly AgentPaneThread[]
): AgentPaneThread | undefined {
  if (!binding) {
    return undefined
  }
  return threads.find((thread) => {
    const candidate = taskHubConversation(thread)
    if (binding.codexThreadId) {
      const entry = thread.currentAgentEntry ?? thread.paneEntry ?? thread.latestEvent?.entry
      return (
        candidate.hostId === 'local' &&
        thread.agentType === 'codex' &&
        entry?.providerSession?.id === binding.codexThreadId
      )
    }
    return (
      candidate.hostId === binding.hostId &&
      candidate.workspaceId === binding.workspaceId &&
      candidate.paneKey === binding.paneKey &&
      (binding.sessionId === null ||
        candidate.sessionId === binding.sessionId ||
        (chatPaneKeySessionId(thread.paneKey) !== null &&
          (thread.currentAgentEntry ?? thread.paneEntry ?? thread.latestEvent?.entry)
            ?.providerSession?.id === binding.sessionId))
    )
  })
}
