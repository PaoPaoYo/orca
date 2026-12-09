import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import {
  taskHubReviewDecision,
  type TaskHubReviewProposal
} from '../../shared/taskhub/taskhub-review'
import type { TaskHubResult } from '../../shared/taskhub/taskhub-types'
import { readTaskHub } from './taskhub-cli'
import { taskHubId } from './taskhub-data'
import { getTaskHubDevelopmentStore } from './taskhub-development-store'
import { publishTaskHubRefresh } from './taskhub-refresh'

const contextSchema = lazyZodSchema(() =>
  z.object({
    task: z.object({
      id: taskHubId,
      reviewerId: taskHubId,
      status: z.string(),
      acceptanceCriteriaVersion: z.number().int(),
      checklistRevision: z.number().int(),
      checklist: z.array(z.object({ id: taskHubId })).nullish()
    }),
    pendingClosure: z.object({ id: taskHubId, taskId: taskHubId }).nullish(),
    acceptanceReviews: z
      .array(
        z.object({
          closureRequestId: taskHubId,
          result: z.string(),
          comment: z.string()
        })
      )
      .nullish()
  })
)
const identitySchema = lazyZodSchema(() => z.object({ id: taskHubId, active: z.literal(true) }))
const submitting = new Set<string>()

type ReviewContext = z.infer<typeof contextSchema>
const noReview = { ok: false as const, error: 'request-failed' as const }

export async function reviewAccount() {
  return readTaskHub(['whoami'], (value) => identitySchema.parse(value))
}

export async function readReviewContext(
  taskId: string,
  accountId: string
): Promise<TaskHubResult<ReviewContext>> {
  return readTaskHub(['task', 'acceptance-context', '--id', taskId], (value) => {
    const context = contextSchema.parse(value)
    if (
      context.task.id !== taskId ||
      context.task.reviewerId !== accountId ||
      (context.pendingClosure && context.pendingClosure.taskId !== taskId)
    ) {
      throw new Error('TaskHub reviewer or task changed')
    }
    return context
  })
}

export async function proposeTaskHubReview(
  taskId: string,
  sessionId: string,
  requested: unknown
): Promise<TaskHubReviewProposal> {
  const decision = taskHubReviewDecision.parse(requested)
  const account = await reviewAccount()
  if (!account.ok) {
    throw new Error('Could not verify the TaskHub reviewer.')
  }
  const accountId = account.data.id
  const store = getTaskHubDevelopmentStore()
  const registered = await store.review(accountId, taskId)
  if (!registered || registered.sessionId !== sessionId) {
    throw new Error('Open this task with Review with AI before proposing a decision.')
  }
  const context = await readReviewContext(taskId, accountId)
  if (
    !context.ok ||
    !context.data.pendingClosure ||
    context.data.task.status !== 'READY_FOR_ACCEPTANCE'
  ) {
    throw new Error('No pending TaskHub acceptance request could be verified for this reviewer.')
  }
  const { task } = context.data
  if (
    decision.result === 'rejected' &&
    decision.affectedChecklistItems.some(
      (item) => !task.checklist?.some(({ id }) => id === item.checklistItemId)
    )
  ) {
    throw new Error('An affected checklist item does not belong to this TaskHub task.')
  }
  const proposal: TaskHubReviewProposal = {
    id: randomUUID(),
    sessionId,
    closureId: context.data.pendingClosure.id,
    criteriaVersion: task.acceptanceCriteriaVersion,
    checklistRevision: task.checklistRevision,
    decision
  }
  if (!(await store.saveReviewProposal(accountId, taskId, proposal))) {
    throw new Error('Another review session replaced this one.')
  }
  await publishTaskHubRefresh().catch(() => {})
  return proposal
}

function proposalMatches(context: ReviewContext, proposal: TaskHubReviewProposal): boolean {
  return (
    context.task.status === 'READY_FOR_ACCEPTANCE' &&
    context.pendingClosure?.id === proposal.closureId &&
    context.task.acceptanceCriteriaVersion === proposal.criteriaVersion &&
    context.task.checklistRevision === proposal.checklistRevision
  )
}

async function writeReview(taskId: string, proposal: TaskHubReviewProposal): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), 'orca-taskhub-review-'))
  try {
    const file = join(directory, 'review.json')
    await writeFile(file, JSON.stringify(proposal.decision), { mode: 0o600 })
    await readTaskHub(
      [
        'closure',
        'review',
        '--task-id',
        taskId,
        '--request-id',
        proposal.closureId,
        '--file',
        file
      ],
      () => undefined
    )
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => {})
  }
}

export async function submitTaskHubReview(
  taskId: string,
  accountId: string,
  proposalId: string
): Promise<TaskHubResult<string>> {
  if (submitting.has(taskId)) {
    return noReview
  }
  submitting.add(taskId)
  try {
    const store = getTaskHubDevelopmentStore()
    const registered = await store.review(accountId, taskId)
    const proposal = registered?.proposal
    if (!proposal || proposal.id !== proposalId) {
      return noReview
    }
    const synced = await readTaskHub(['sync'], () => undefined)
    if (!synced.ok) {
      return synced
    }
    const before = await readReviewContext(taskId, accountId)
    if (
      !before.ok ||
      !proposalMatches(before.data, proposal) ||
      (await store.review(accountId, taskId))?.proposal?.id !== proposalId
    ) {
      return noReview
    }
    await writeReview(taskId, proposal)
    const after = await readReviewContext(taskId, accountId)
    const expectedStatus = proposal.decision.result === 'accepted' ? 'ACCEPTED' : 'REJECTED'
    if (
      !after.ok ||
      after.data.task.status !== expectedStatus ||
      !after.data.acceptanceReviews?.some(
        (review) =>
          review.closureRequestId === proposal.closureId &&
          review.result === proposal.decision.result &&
          review.comment === proposal.decision.comment
      )
    ) {
      return noReview
    }
    await store.clearReviewProposal(accountId, taskId, proposalId)
    await publishTaskHubRefresh().catch(() => {})
    return { ok: true, data: expectedStatus }
  } catch {
    return noReview
  } finally {
    submitting.delete(taskId)
  }
}
