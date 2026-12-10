import { taskHubReviewDecision } from '../../taskhub/taskhub-review'
import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const TaskHubConversationParams = lazyZodSchema(() =>
  z
    .object({
      taskId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/),
      orcaSessionId: z.string().min(1).max(1024).optional(),
      paneKey: z.string().min(1).max(1024).optional(),
      codexThreadId: z.string().min(1).max(1024).optional(),
      worktree: z.string().min(1).max(8192).optional(),
      kind: z.enum(['task', 'review']).optional()
    })
    .strict()
)

export const TaskHubReviewProposalParams = lazyZodSchema(() =>
  z
    .object({
      taskId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/),
      sessionId: z.string().min(1).max(1024),
      decision: taskHubReviewDecision
    })
    .strict()
)
