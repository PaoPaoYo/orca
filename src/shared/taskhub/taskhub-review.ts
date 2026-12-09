import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

const comment = () => z.string().trim().min(1).max(8000)
export const taskHubReviewDecision = lazyZodSchema(() =>
  z.discriminatedUnion('result', [
    z.object({ result: z.literal('accepted'), comment: comment() }).strict(),
    z
      .object({
        result: z.literal('rejected'),
        comment: comment(),
        rejectType: z.enum([
          'implementation_defect',
          'criteria_changed',
          'scope_changed',
          'evidence_missing',
          'quality_issue'
        ]),
        affectedChecklistItems: z
          .array(
            z
              .object({
                checklistItemId: z.string().min(1).max(128),
                status: z.enum(['not_started', 'in_progress', 'blocked', 'rejected']),
                reason: z.string().trim().min(1).max(2000)
              })
              .strict()
          )
          .max(200),
        remediation: comment()
      })
      .strict()
  ])
)

export const taskHubReviewProposal = lazyZodSchema(() =>
  z.object({
    id: z.string().uuid(),
    sessionId: z.string().min(1),
    closureId: z.string().min(1),
    criteriaVersion: z.number().int(),
    checklistRevision: z.number().int(),
    decision: taskHubReviewDecision
  })
)
export type TaskHubReviewProposal = z.infer<typeof taskHubReviewProposal>
