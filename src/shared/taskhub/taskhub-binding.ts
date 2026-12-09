import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const taskHubBindingSchema = lazyZodSchema(() =>
  z.object({
    paneKey: z.string().min(1).max(1024),
    workspaceId: z.string().min(1).max(4096),
    hostId: z.string().min(1).max(1024),
    title: z.string().max(1024),
    sessionId: z.string().max(1024).nullable()
  })
)
export type TaskHubBinding = z.infer<typeof taskHubBindingSchema>

export function sameTaskHubConversation(left: TaskHubBinding, right: TaskHubBinding): boolean {
  return (
    left.paneKey === right.paneKey &&
    left.workspaceId === right.workspaceId &&
    left.hostId === right.hostId &&
    left.sessionId === right.sessionId
  )
}
