import { stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { TaskHubResult, TaskHubWorkspaceContext } from '../../shared/taskhub/taskhub-types'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import {
  taskHubBindingSchema,
  taskHubWorkspaceBindingSchema
} from '../../shared/taskhub/taskhub-binding'
import { canonicalExecutionHostId } from '../../shared/execution-host/execution-host'
import { publishTaskHubRefresh } from './taskhub-refresh'
import { readTaskHub } from './taskhub-cli'
import { parseTaskHubDetail, parseTaskHubWorkbenchAccount, taskHubId } from './taskhub-data'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { listTaskHubConversations, verifyTaskHubConversation } from './taskhub-conversation-catalog'
import { getTaskHubDevelopmentStore } from './taskhub-development-store'

const keySchema = lazyZodSchema(() => z.object({ accountId: taskHubId, taskId: taskHubId }))
const currentUser = lazyZodSchema(() => z.object({ id: taskHubId, active: z.literal(true) }))

const migrationSchema = lazyZodSchema(() =>
  z.array(z.object({ taskId: taskHubId, binding: taskHubBindingSchema })).max(500)
)

export function registerTaskHubDevelopmentHandlers(
  ipc: IpcHandleRegistrar,
  runtime: OrcaRuntimeService
): void {
  const store = getTaskHubDevelopmentStore()
  async function withTask(
    raw: unknown,
    directory?: unknown
  ): Promise<TaskHubResult<TaskHubWorkspaceContext>> {
    const key = keySchema.safeParse(raw)
    if (!key.success) {
      return { ok: false, error: 'request-failed' }
    }
    const { accountId, taskId } = key.data
    const account = await readTaskHub(['whoami'], (data) => currentUser.parse(data))
    if (!account.ok) {
      return account
    }
    if (account.data.id !== accountId) {
      return { ok: false, error: 'wrong-profile' }
    }
    const task = await readTaskHub(['task', 'show', '--id', taskId], (data) =>
      parseTaskHubDetail(data, taskId)
    )
    if (!task.ok) {
      return task
    }
    try {
      if (directory !== undefined) {
        const valid =
          directory === null ||
          (typeof directory === 'string' &&
            directory.length <= 4096 &&
            isAbsolute(directory) &&
            (await stat(directory)).isDirectory())
        if (!valid) {
          return { ok: false, error: 'request-failed' }
        }
        await store.saveWorkspace(accountId, taskId, task.data.scope, directory)
      }
      const [directoryInfo, links] = await Promise.all([
        store.workspace(accountId, taskId, task.data.scope),
        store.conversationLinks(accountId, [taskId])
      ])
      return {
        ok: true,
        data: {
          ...directoryInfo,
          links: links[taskId] ?? { workspace: null, review: null }
        }
      }
    } catch {
      return { ok: false, error: 'request-failed' }
    }
  }
  ipc.handle('taskhub:listConversations', async () => {
    try {
      return { ok: true, data: await listTaskHubConversations(runtime) }
    } catch {
      return { ok: false, error: 'request-failed' }
    }
  })
  ipc.handle(
    'taskhub:changeConversation',
    async (_event, raw: unknown, kind: unknown, desired: unknown, expected: unknown) => {
      const key = keySchema.safeParse(raw)
      const parsed = taskHubBindingSchema.nullable().safeParse(desired)
      const previous = taskHubBindingSchema.nullable().safeParse(expected)
      if (!key.success || !parsed.success || !previous.success || kind !== 'review') {
        return { ok: false, error: 'request-failed' }
      }
      const trusted = await withTask(key.data)
      if (!trusted.ok) {
        return trusted
      }
      const { accountId, taskId } = key.data
      try {
        const binding = parsed.data ? await verifyTaskHubConversation(parsed.data, runtime) : null
        if (parsed.data && !binding) {
          return { ok: false, error: 'no-matching-conversation' }
        }
        if (!(await store.changeConversation(accountId, taskId, kind, binding, previous.data))) {
          return { ok: false, error: 'binding-changed' }
        }
        await publishTaskHubRefresh().catch(() => {})
        return { ok: true, data: null }
      } catch {
        return { ok: false, error: 'request-failed' }
      }
    }
  )
  ipc.handle(
    'taskhub:changeTaskWorkspace',
    async (_event, raw: unknown, desired: unknown, expected: unknown) => {
      const key = keySchema.safeParse(raw)
      const next = taskHubWorkspaceBindingSchema.nullable().safeParse(desired)
      const previous = taskHubWorkspaceBindingSchema.nullable().safeParse(expected)
      if (!key.success || !next.success || !previous.success) {
        return { ok: false, error: 'request-failed' }
      }
      const trusted = await withTask(key.data)
      if (!trusted.ok) {
        return trusted
      }
      if (next.data) {
        const hostId = canonicalExecutionHostId(next.data.hostId)
        const workspace =
          hostId &&
          (await runtime
            .showManagedWorktree(`id:${next.data.workspaceId}`, hostId, { matchFolders: true })
            .catch(() => null))
        if (!workspace || workspace.id !== next.data.workspaceId || hostId !== next.data.hostId) {
          return { ok: false, error: 'no-matching-workspace' }
        }
      }
      try {
        const { accountId, taskId } = key.data
        if (!(await store.changeTaskWorkspace(accountId, taskId, next.data, previous.data))) {
          return { ok: false, error: 'binding-changed' }
        }
        await publishTaskHubRefresh().catch(() => {})
        return { ok: true, data: null }
      } catch {
        return { ok: false, error: 'request-failed' }
      }
    }
  )
  ipc.handle('taskhub:migrateBindings', async (_event, accountId: unknown, raw: unknown) => {
    const migration = migrationSchema.safeParse(raw)
    if (!migration.success) {
      return { ok: false, error: 'request-failed' }
    }
    const workbench = await readTaskHub(['workbench', 'me'], parseTaskHubWorkbenchAccount)
    if (!workbench.ok) {
      return workbench
    }
    if (workbench.data.accountId !== accountId) {
      return { ok: false, error: 'wrong-profile' }
    }
    const tasks = new Set(workbench.data.tasks.map((task) => task.id))
    const bindings = migration.data.filter((item) => tasks.has(item.taskId))
    try {
      await store.migrateBindings(workbench.data.accountId, bindings)
      await publishTaskHubRefresh().catch(() => {})
      return { ok: true, data: await store.conversationLinks(workbench.data.accountId, [...tasks]) }
    } catch {
      return { ok: false, error: 'request-failed' }
    }
  })
  ipc.handle('taskhub:workspace', (_event, args: unknown) => withTask(args))
  ipc.handle('taskhub:saveWorkspace', (_event, args: unknown, directory: unknown) =>
    withTask(args, directory)
  )
}
