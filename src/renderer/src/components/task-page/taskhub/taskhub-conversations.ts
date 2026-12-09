import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { openExistingStructuredSession } from '@/lib/agent-session/open/open-existing-structured-session'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import {
  executionHostIdForStructuredTarget,
  structuredAgentSessionTargetForHost
} from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { createActivityThreadActions } from '@/components/activity/thread-list/activity-thread-actions'
import { chatPaneKeySessionId } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import { getWorktreeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import {
  sameTaskHubConversation,
  type TaskHubBinding,
  type TaskHubConversationKind
} from '../../../../../shared/taskhub/taskhub-binding'

export function taskHubConversation(thread: AgentPaneThread): TaskHubBinding {
  const entry = thread.currentAgentEntry ?? thread.paneEntry ?? thread.latestEvent?.entry
  return {
    paneKey: thread.paneKey,
    workspaceId: thread.worktree.id,
    hostId: getWorktreeExecutionHostId(thread.worktree, thread.repo ?? undefined),
    title: thread.paneTitle,
    agent: thread.agentType,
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
  return threads.find((thread) => sameTaskHubConversation(binding, taskHubConversation(thread)))
}

export function taskHubConversationActionLabel(
  t: Translate,
  kind: TaskHubConversationKind,
  binding: TaskHubBinding | null
): string {
  if (kind === 'review') {
    return binding
      ? t('taskHub.openReviewConversation', 'Open review conversation')
      : t('taskHub.reviewAction', 'Review with AI')
  }
  return binding
    ? t('taskHub.openTaskConversation', 'Open task conversation')
    : t('taskHub.planAction', 'Plan with AI')
}

export function openTaskHubConversation(binding: TaskHubBinding, threads: AgentPaneThread[]): void {
  const thread = findTaskHubConversation(binding, threads)
  if (thread) {
    const { acknowledgeAgents, unacknowledgeAgents } = useAppStore.getState()
    createActivityThreadActions({
      getMarkAllReadThreads: () => threads,
      acknowledgeAgents,
      unacknowledgeAgents
    }).selectThread(thread)
    return
  }
  const sessionId = chatPaneKeySessionId(binding.paneKey)
  const target = structuredAgentSessionTargetForHost(binding.hostId)
  const unavailable = () =>
    toast.error(translate('taskHub.sessionUnavailable', 'Conversation unavailable'))
  if (!sessionId || !target) {
    unavailable()
    return
  }
  void openExistingStructuredSession(
    { workspaceId: binding.workspaceId, sessionId },
    {
      target,
      present: (outcome, result) => {
        if (outcome === 'activated' && result.kind === 'opened') {
          activateAndRevealWorkspace(result.target.worktreeId, {
            executionHostId: executionHostIdForStructuredTarget(target)
          })
        } else {
          unavailable()
        }
      }
    }
  ).catch(unavailable)
}
