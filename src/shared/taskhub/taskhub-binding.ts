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

export const taskHubWorkspaceBindingSchema = lazyZodSchema(() =>
  taskHubBindingSchema.pick({ workspaceId: true, hostId: true })
)
export type TaskHubWorkspaceBinding = z.infer<typeof taskHubWorkspaceBindingSchema>
export type TaskHubConversationLinks = {
  workspace: TaskHubWorkspaceBinding | null
  review: TaskHubBinding | null
}

export function taskHubWorkspaceBinding({
  workspaceId,
  hostId
}: TaskHubWorkspaceBinding): TaskHubWorkspaceBinding {
  return { workspaceId, hostId }
}

export function sameTaskHubWorkspace(
  left: TaskHubWorkspaceBinding | null,
  right: TaskHubWorkspaceBinding | null
): boolean {
  if (!left || !right) {
    return left === right
  }
  return left.workspaceId === right.workspaceId && left.hostId === right.hostId
}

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
