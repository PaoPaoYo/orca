import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type {
  TaskHubBusinessActivity,
  TaskHubBusinessRecord,
  TaskHubVerification
} from '../../shared/taskhub/taskhub-types'
import { taskHubId } from './taskhub-data'

const businessRecords = lazyZodSchema(() =>
  z
    .array(
      z.object({
        id: z.string().min(1),
        taskId: taskHubId,
        state: z.string().nullish(),
        status: z.string().nullish(),
        result: z.string().nullish(),
        createdAt: z.string().nullish(),
        checkedAt: z.string().nullish(),
        submittedAt: z.string().nullish(),
        reviewedAt: z.string().nullish(),
        conclusion: z.string().nullish(),
        summary: z.string().nullish(),
        deliverySummary: z.string().nullish(),
        completionSummary: z.string().nullish(),
        comment: z.string().nullish(),
        reviewComment: z.string().nullish(),
        reviewResult: z.string().nullish(),
        rejectReason: z.string().nullish(),
        question: z.string().nullish(),
        reason: z.string().nullish(),
        evidenceRefs: z.array(z.string()).nullish()
      })
    )
    .nullish()
)

function recordsFor(raw: z.infer<typeof businessRecords>, taskId: string): TaskHubBusinessRecord[] {
  return (raw ?? [])
    .filter((record) => record.taskId === taskId)
    .map((record) => ({
      id: record.id,
      status: record.status ?? record.state ?? record.result ?? record.reviewResult ?? '',
      occurredAt:
        record.reviewedAt ?? record.submittedAt ?? record.checkedAt ?? record.createdAt ?? '',
      text: [
        ...new Set(
          [
            record.question,
            record.deliverySummary,
            record.completionSummary,
            record.summary,
            record.conclusion,
            record.reviewComment,
            record.comment,
            record.rejectReason,
            record.reason
          ].filter(Boolean)
        )
      ].join('\n\n'),
      evidence: record.evidenceRefs ?? []
    }))
    .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
}

const timeline = lazyZodSchema(() =>
  z.object({
    events: z.array(
      z.object({
        id: z.string(),
        taskId: taskHubId,
        eventType: z.string(),
        occurredAt: z.string(),
        actorName: z.string().nullish(),
        reason: z.string().nullish(),
        toStatus: z.string().nullish(),
        payload: z.object({ label: z.string().nullish() }).nullish()
      })
    ),
    clarifications: businessRecords,
    transfers: businessRecords,
    closureRequests: businessRecords,
    acceptanceReviews: businessRecords
  })
)

export function parseTaskHubTimeline(value: unknown, taskId: string): TaskHubBusinessActivity {
  const activity = timeline.parse(value)
  const isPending = (record: TaskHubBusinessRecord): boolean =>
    ['open', 'pending'].includes(record.status)
  return {
    events: activity.events
      .filter((event) => event.taskId === taskId)
      .map(({ id, eventType, occurredAt, actorName, reason, toStatus, payload }) => ({
        id,
        type: eventType,
        occurredAt,
        actorName: actorName ?? '',
        reason: reason ?? '',
        toStatus: toStatus ?? '',
        ...(payload?.label ? { label: payload.label } : {})
      }))
      .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt)),
    pending: [
      ...recordsFor(activity.clarifications, taskId)
        .filter(isPending)
        .map((record) => ({ ...record, kind: 'clarification' as const })),
      ...recordsFor(activity.transfers, taskId)
        .filter(isPending)
        .map((record) => ({ ...record, kind: 'transfer' as const }))
    ],
    submissions: recordsFor(activity.closureRequests, taskId),
    reviews: recordsFor(activity.acceptanceReviews, taskId)
  }
}

const verification = lazyZodSchema(() =>
  z.object({
    verification: z.object({
      taskId: taskHubId,
      verificationMode: z.string(),
      verificationStatus: z.string(),
      verificationRequiredReason: z.string().nullish()
    }),
    check: z.object({ missing: z.array(z.string()).nullish() }).nullish(),
    records: businessRecords
  })
)

export function parseTaskHubVerification(value: unknown, taskId: string): TaskHubVerification {
  const task = verification.parse(value)
  if (task.verification.taskId !== taskId) {
    throw new Error('TaskHub returned verification for a different task')
  }
  return {
    mode: task.verification.verificationMode,
    status: task.verification.verificationStatus,
    requiredReason: task.verification.verificationRequiredReason ?? '',
    missing: task.check?.missing ?? [],
    records: recordsFor(task.records, taskId)
  }
}

const checklistRevisions = lazyZodSchema(() =>
  z.object({ items: businessRecords, hasMore: z.boolean() })
)

export function parseTaskHubChecklistRevisions(value: unknown, taskId: string) {
  const page = checklistRevisions.parse(value)
  return {
    pageSize: page.items?.length ?? 0,
    hasMore: page.hasMore,
    records: recordsFor(page.items, taskId).filter((record) =>
      ['pending', 'proposed'].includes(record.status)
    )
  }
}
