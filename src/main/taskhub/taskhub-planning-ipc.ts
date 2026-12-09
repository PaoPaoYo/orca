import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { z } from 'zod'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import {
  sameTaskHubWorkspace,
  taskHubWorkspaceBindingSchema
} from '../../shared/taskhub/taskhub-binding'
import type { TaskHubDetail, TaskHubResult } from '../../shared/taskhub/taskhub-types'
import { readTaskHub } from './taskhub-cli'
import { parseTaskHubDetail, taskHubId } from './taskhub-data'
import { getTaskHubDevelopmentStore } from './taskhub-development-store'
import { publishTaskHubRefresh } from './taskhub-refresh'

const requestSchema = lazyZodSchema(() =>
  z
    .object({
      accountId: taskHubId,
      taskId: taskHubId,
      sessionId: z.string().min(1).max(1024),
      workspaceId: z.string().min(1).max(4096),
      expected: taskHubWorkspaceBindingSchema.nullable()
    })
    .strict()
)
const identity = lazyZodSchema(() => z.object({ id: taskHubId, active: z.literal(true) }))
const pending = new Set<string>()

async function startTask(task: TaskHubDetail): Promise<TaskHubResult<TaskHubDetail>> {
  const directory = await mkdtemp(join(tmpdir(), 'orca-taskhub-start-'))
  try {
    const file = join(directory, 'start.json')
    const understanding = [
      task.code,
      task.title,
      task.description,
      task.dueAt,
      task.acceptanceCriteria,
      ...task.checklist.map((item) => item.title)
    ]
      .filter(Boolean)
      .join('\n')
    await writeFile(
      file,
      JSON.stringify({
        action: 'acknowledge_and_start',
        text: understanding.slice(0, 4000),
        reason: 'The owner started a planning session in OrcaTaskHub.'
      }),
      { mode: 0o600 }
    )
    const synced = await readTaskHub(['sync'], () => undefined)
    if (!synced.ok) {
      return synced
    }
    const current = await readTaskHub(['task', 'show', '--id', task.id], (value) =>
      parseTaskHubDetail(value, task.id)
    )
    if (!current.ok || current.data.ownerId !== task.ownerId) {
      return { ok: false, error: 'request-failed' }
    }
    if (
      current.data.status === 'IN_PROGRESS' &&
      current.data.acknowledgementStatus === 'acknowledged'
    ) {
      return current
    }
    if (current.data.status !== 'TODO' || !current.data.canStart) {
      return { ok: false, error: 'request-failed' }
    }
    await readTaskHub(['task', 'acknowledge', '--id', task.id, '--file', file], () => undefined)
    const result = await readTaskHub(['task', 'show', '--id', task.id], (value) =>
      parseTaskHubDetail(value, task.id)
    )
    return result.ok &&
      result.data.status === 'IN_PROGRESS' &&
      result.data.acknowledgementStatus === 'acknowledged'
      ? result
      : { ok: false, error: 'request-failed' }
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => {})
  }
}

export function registerTaskHubPlanningHandler(
  ipc: IpcHandleRegistrar,
  runtime: OrcaRuntimeService
): void {
  ipc.handle(
    'taskhub:preparePlanningSession',
    async (_event, requested: unknown): Promise<TaskHubResult<TaskHubDetail>> => {
      const parsed = requestSchema.safeParse(requested)
      if (!parsed.success || pending.has(parsed.data.taskId)) {
        return { ok: false, error: 'request-failed' }
      }
      const { accountId, taskId, sessionId, workspaceId, expected } = parsed.data
      pending.add(taskId)
      try {
        const session = (await runtime.openAgentSessionRecordStore()).getConversation(sessionId)
        if (
          session?.location.workspaceId !== workspaceId ||
          session.location.executionHostId !== 'local' ||
          session.provider !== 'codex'
        ) {
          return { ok: false, error: 'request-failed' }
        }
        const owner = await readTaskHub(['whoami'], (value) => identity.parse(value))
        if (!owner.ok) {
          return owner
        }
        if (owner.data.id !== accountId) {
          return { ok: false, error: 'wrong-profile' }
        }
        const task = await readTaskHub(['task', 'show', '--id', taskId], (value) =>
          parseTaskHubDetail(value, taskId)
        )
        if (!task.ok) {
          return task
        }
        if (
          task.data.ownerId !== accountId ||
          (task.data.status !== 'IN_PROGRESS' &&
            !(task.data.status === 'TODO' && task.data.canStart))
        ) {
          return { ok: false, error: 'request-failed' }
        }
        const store = getTaskHubDevelopmentStore()
        const links = await store.conversationLinks(accountId, [taskId])
        if (!sameTaskHubWorkspace(links[taskId]?.workspace ?? null, expected)) {
          return { ok: false, error: 'binding-changed' }
        }
        const result = task.data.status === 'TODO' ? await startTask(task.data) : task
        if (!result.ok) {
          return result
        }
        const saved = await store.changeTaskWorkspace(
          accountId,
          taskId,
          { workspaceId, hostId: session.location.executionHostId },
          expected
        )
        if (!saved) {
          return { ok: false, error: 'binding-changed' }
        }
        await publishTaskHubRefresh().catch(() => {})
        return result
      } catch {
        return { ok: false, error: 'request-failed' }
      } finally {
        pending.delete(taskId)
      }
    }
  )
}
