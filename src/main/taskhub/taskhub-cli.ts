import { runProcess } from '@orca/process-host'
import { homedir } from 'node:os'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { resolveLoginShellEnvironment } from '../startup/shell-environment/login-shell-environment'
import {
  TASKHUB_API_URL,
  type TaskHubBusinessRecord,
  type TaskHubFailure,
  type TaskHubResult,
  type TaskHubWorkspaceTask
} from '../../shared/taskhub/taskhub-types'
import { parseTaskHubDetail, parseTaskHubWorkbenchAccount, taskHubId } from './taskhub-data'

import {
  parseTaskHubChecklistRevisions,
  parseTaskHubTimeline,
  parseTaskHubVerification
} from './taskhub-business-data'

import { getTaskHubDevelopmentStore } from './taskhub-development-store'
import { enrichTaskHubBoard } from './taskhub-board-data'
import { mapWithConcurrency } from '../../shared/concurrency/map-with-concurrency'

const profile = lazyZodSchema(() => z.object({ baseUrl: z.string() }))
const envelope = lazyZodSchema(() => z.object({ status: z.literal('ok'), data: z.unknown() }))
const identity = lazyZodSchema(() => z.object({ name: z.string(), active: z.boolean() }))

export async function readTaskHub<T>(
  args: string[],
  parse: (value: unknown) => T,
  appendJson = true
): Promise<TaskHubResult<T>> {
  if (process.platform === 'win32') {
    return { ok: false, error: 'unsupported' }
  }
  try {
    const env = await resolveLoginShellEnvironment({ refreshAfterMs: 15_000 })
    const run = async (command: string[]): Promise<unknown> => {
      const result = await runProcess({
        program: 'taskhub',
        args: command,
        cwd: homedir(),
        env,
        timeoutMs: 15_000,
        maxOutputBytes: 4 * 1024 * 1024,
        killOnOutputLimit: true
      })
      if (result.code !== 0 || result.timedOut || result.outputTruncated) {
        throw new Error('TaskHub CLI request failed')
      }
      return JSON.parse(result.stdout)
    }
    const currentProfile = profile.parse(await run(['profile', 'current']))
    if (currentProfile.baseUrl.replace(/\/$/, '') !== TASKHUB_API_URL) {
      return { ok: false, error: 'wrong-profile' }
    }
    return {
      ok: true,
      data: parse(envelope.parse(await run(appendJson ? [...args, '--json'] : args)).data)
    }
  } catch (error) {
    // Command errors may contain company data or credential-bearing configuration.
    const failure: TaskHubFailure =
      error instanceof Error && 'code' in error && error.code === 'ENOENT'
        ? 'cli-missing'
        : 'request-failed'
    return { ok: false, error: failure }
  }
}

async function readChecklistRevisions(
  taskId: string
): Promise<TaskHubResult<TaskHubBusinessRecord[]>> {
  const records: TaskHubBusinessRecord[] = []
  let offset = 0
  for (let page = 0; page < 50; page++) {
    const result = await readTaskHub(
      [
        'api',
        '--method',
        'GET',
        '--path',
        `/v1/tasks/${encodeURIComponent(taskId)}/checklist-revisions?limit=20&offset=${offset}`
      ],
      (data) => parseTaskHubChecklistRevisions(data, taskId),
      false
    )
    if (!result.ok) {
      return result
    }
    records.push(...result.data.records)
    if (!result.data.hasMore) {
      return { ok: true, data: records }
    }
    if (result.data.pageSize === 0) {
      break
    }
    offset += result.data.pageSize
  }
  return { ok: false, error: 'request-failed' }
}

async function readWorkspaceTasks(): Promise<TaskHubResult<TaskHubWorkspaceTask[]>> {
  const store = getTaskHubDevelopmentStore()
  if (!Object.keys(await store.linkedWorkspaces()).length) {
    return { ok: true, data: [] }
  }
  const account = await readTaskHub(['workbench', 'me'], parseTaskHubWorkbenchAccount)
  if (!account.ok) {
    return account
  }
  const bindings = await store.linkedWorkspaces(account.data.accountId)
  const ids = Object.keys(bindings)
  const tasks = new Map(account.data.tasks.map((task) => [task.id, task]))
  if (ids.some((id) => tasks.get(id)?.progressPercent == null)) {
    for (const task of await enrichTaskHubBoard(account.data)) {
      tasks.set(task.id, task)
    }
  }
  const linked = await mapWithConcurrency(ids, 3, async (taskId): Promise<TaskHubWorkspaceTask> => {
    const task = tasks.get(taskId)
    const detail =
      task?.progressPercent != null
        ? null
        : await readTaskHub(['task', 'show', '--id', taskId], (value) =>
            parseTaskHubDetail(value, taskId)
          )
    const current = detail?.ok ? detail.data : task
    return {
      binding: bindings[taskId],
      taskId,
      code: current?.code ?? '',
      status: current?.status ?? '',
      progressPercent: current?.progressPercent ?? null
    }
  })
  return { ok: true, data: linked }
}

export function registerTaskHubHandlers(ipc: IpcHandleRegistrar): void {
  let workspaceTasks: ReturnType<typeof readWorkspaceTasks> | undefined
  ipc.handle('taskhub:workspaceTasks', () => {
    workspaceTasks ??= readWorkspaceTasks()
      .catch(() => ({ ok: false as const, error: 'request-failed' as const }))
      .finally(() => {
        workspaceTasks = undefined
      })
    return workspaceTasks
  })
  ipc.handle('taskhub:status', () =>
    readTaskHub(['whoami'], (data) => {
      const account = identity.parse(data)
      if (!account.active) {
        throw new Error('TaskHub account is inactive')
      }
      return { name: account.name }
    })
  )
  ipc.handle('taskhub:list', async () => {
    const result = await readTaskHub(['workbench', 'me'], parseTaskHubWorkbenchAccount)
    if (!result.ok) {
      return result
    }
    try {
      const { accountId } = result.data
      const tasks = await enrichTaskHubBoard(result.data)
      const conversationLinks = await getTaskHubDevelopmentStore().conversationLinks(
        accountId,
        tasks.map(({ id }) => id)
      )
      return { ok: true, data: { accountId, tasks, conversationLinks } }
    } catch {
      return { ok: false, error: 'request-failed' }
    }
  })
  ipc.handle('taskhub:timeline', (_event, rawId: unknown) => {
    const id = taskHubId.safeParse(rawId)
    return id.success
      ? readTaskHub(['task', 'timeline', '--id', id.data], (data) =>
          parseTaskHubTimeline(data, id.data)
        )
      : { ok: false, error: 'request-failed' }
  })
  ipc.handle('taskhub:checklistRevisions', (_event, rawId: unknown) => {
    const id = taskHubId.safeParse(rawId)
    return id.success ? readChecklistRevisions(id.data) : { ok: false, error: 'request-failed' }
  })
  ipc.handle('taskhub:verification', (_event, rawId: unknown) => {
    const id = taskHubId.safeParse(rawId)
    return id.success
      ? readTaskHub(['task', 'verification', 'show', '--id', id.data], (data) =>
          parseTaskHubVerification(data, id.data)
        )
      : { ok: false, error: 'request-failed' }
  })
  ipc.handle('taskhub:detail', (_event, rawId: unknown) => {
    const id = taskHubId.safeParse(rawId)
    if (!id.success) {
      return { ok: false, error: 'request-failed' }
    }
    return readTaskHub(['task', 'show', '--id', id.data], (data) =>
      parseTaskHubDetail(data, id.data)
    )
  })
}
