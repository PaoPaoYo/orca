import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { getTaskHubDevelopmentStore } from './taskhub-development-store'
import { taskHubId } from './taskhub-data'
import { nativeTaskHubConversation } from './taskhub-conversation-catalog'
import { publishTaskHubRefresh } from './taskhub-refresh'
import { readReviewContext, reviewAccount, submitTaskHubReview } from './taskhub-review-operations'

const key = lazyZodSchema(() => z.object({ accountId: taskHubId, taskId: taskHubId }))
const begin = lazyZodSchema(() =>
  key.extend({ sessionId: z.string().min(1).max(1024), workspaceId: z.string().min(1).max(4096) })
)
const proposal = lazyZodSchema(() => z.string().uuid())
const failure = { ok: false as const, error: 'request-failed' as const }

export function registerTaskHubReviewHandlers(
  ipc: IpcHandleRegistrar,
  runtime: OrcaRuntimeService
): void {
  const store = getTaskHubDevelopmentStore()
  const ownsReviewerAccount = async (accountId: string) => {
    const current = await reviewAccount()
    return current.ok && current.data.id === accountId
  }
  ipc.handle('taskhub:beginReview', async (_event, raw: unknown) => {
    const args = begin.safeParse(raw)
    if (!args.success) {
      return failure
    }
    const { accountId, taskId, sessionId, workspaceId } = args.data
    try {
      if (!(await ownsReviewerAccount(accountId))) {
        return failure
      }
      const session = (await runtime.openAgentSessionRecordStore()).getConversation(sessionId)
      const context = await readReviewContext(taskId, accountId)
      if (
        session?.location.workspaceId !== workspaceId ||
        session.location.executionHostId !== 'local' ||
        !context.ok ||
        !context.data.pendingClosure ||
        context.data.task.status !== 'READY_FOR_ACCEPTANCE'
      ) {
        return failure
      }
      if (
        !(await store.changeConversation(
          accountId,
          taskId,
          'review',
          nativeTaskHubConversation(session),
          null,
          true
        ))
      ) {
        return { ok: false, error: 'binding-changed' }
      }
      await publishTaskHubRefresh().catch(() => {})
      return { ok: true, data: null }
    } catch {
      return failure
    }
  })
  ipc.handle('taskhub:reviewProposal', async (_event, raw: unknown) => {
    const args = key.safeParse(raw)
    if (!args.success) {
      return failure
    }
    try {
      if (!(await ownsReviewerAccount(args.data.accountId))) {
        return failure
      }
      const record = await store.review(args.data.accountId, args.data.taskId)
      return { ok: true, data: record?.proposal ?? null }
    } catch {
      return failure
    }
  })
  ipc.handle('taskhub:submitReview', async (_event, raw: unknown, proposedId: unknown) => {
    const args = key.safeParse(raw)
    const id = proposal.safeParse(proposedId)
    if (!args.success || !id.success || !(await ownsReviewerAccount(args.data.accountId))) {
      return failure
    }
    return submitTaskHubReview(args.data.taskId, args.data.accountId, id.data)
  })
}
