import { stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { TaskHubResult, TaskHubWorkspace } from '../../shared/taskhub/taskhub-types'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { taskHubBindingSchema } from '../../shared/taskhub/taskhub-binding'
import { publishTaskHubRefresh } from './taskhub-refresh'
import { readTaskHub } from './taskhub-cli'
import { parseTaskHubDetail, parseTaskHubWorkbenchAccount, taskHubId } from './taskhub-data'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { saveTaskHubBinding, taskHubBindings } from './taskhub-binding-authority'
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
  ): Promise<TaskHubResult<TaskHubWorkspace>> {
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
      return { ok: true, data: await store.workspace(accountId, taskId, task.data.scope) }
    } catch {
      return { ok: false, error: 'request-failed' }
    }
  }
  ipc.handle('taskhub:bind', async (_event, raw: unknown, desired: unknown, previous: unknown) => {
    const key = keySchema.safeParse(raw)
    const binding = taskHubBindingSchema.nullable().safeParse(desired)
    const expected = taskHubBindingSchema.nullable().safeParse(previous)
    if (!key.success || !binding.success || !expected.success) {
      return { ok: false, error: 'request-failed' }
    }
    const trusted = await withTask(key.data)
    if (!trusted.ok) {
      return trusted
    }
    try {
      const saved = await saveTaskHubBinding({
        accountId: key.data.accountId,
        taskId: key.data.taskId,
        desired: binding.data,
        expected: expected.data,
        runtime
      })
      if (!saved) {
        return { ok: false, error: 'binding-changed' }
      }
      await publishTaskHubRefresh().catch(() => {})
      return { ok: true, data: binding.data }
    } catch {
      return { ok: false, error: 'request-failed' }
    }
  })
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
      return { ok: true, data: await taskHubBindings(workbench.data.accountId, [...tasks]) }
    } catch {
      return { ok: false, error: 'request-failed' }
    }
  })
  ipc.handle('taskhub:workspace', (_event, args: unknown) => withTask(args))
  ipc.handle('taskhub:saveWorkspace', (_event, args: unknown, directory: unknown) =>
    withTask(args, directory)
  )
}
