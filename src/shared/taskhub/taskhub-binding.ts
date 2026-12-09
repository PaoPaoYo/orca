import { chatPaneKeySessionId } from '../agent-session/view/chat-pane-address'
import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const taskHubBindingSchema = lazyZodSchema(() =>
  z.object({
    paneKey: z.string().min(1).max(1024),
    workspaceId: z.string().min(1).max(4096),
    hostId: z.string().min(1).max(1024),
    title: z.string().max(1024),
    sessionId: z.string().max(1024).nullable(),
    codexThreadId: z.string().max(128).optional(),
    agent: z.string().min(1).max(128).optional()
  })
)
export type TaskHubBinding = z.infer<typeof taskHubBindingSchema>

export type TaskHubConversationKind = 'task' | 'review'

export type TaskHubConversationLinks = Record<TaskHubConversationKind, TaskHubBinding | null>

export function sameTaskHubConversation(left: TaskHubBinding, right: TaskHubBinding): boolean {
  if (left.hostId !== right.hostId) {
    return false
  }
  const leftChat = chatPaneKeySessionId(left.paneKey)
  const rightChat = chatPaneKeySessionId(right.paneKey)
  if (leftChat || rightChat) {
    return leftChat !== null && leftChat === rightChat
  }
  return (
    left.workspaceId === right.workspaceId &&
    left.sessionId === right.sessionId &&
    (left.paneKey === right.paneKey ||
      Boolean(left.sessionId && left.agent && left.agent === right.agent))
  )
}
