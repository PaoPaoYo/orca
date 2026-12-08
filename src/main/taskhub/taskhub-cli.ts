import { runProcess } from '@orca/process-host'
import { homedir } from 'node:os'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { resolveLoginShellEnvironment } from '../startup/shell-environment/login-shell-environment'
import {
  TASKHUB_API_URL,
  type TaskHubFailure,
  type TaskHubResult
} from '../../shared/taskhub/taskhub-types'
import {
  parseTaskHubDetail,
  parseTaskHubTimeline,
  parseTaskHubWorkbenchAccount,
  taskHubId
} from './taskhub-data'

const profile = lazyZodSchema(() => z.object({ baseUrl: z.string() }))
const envelope = lazyZodSchema(() => z.object({ status: z.literal('ok'), data: z.unknown() }))
const identity = lazyZodSchema(() => z.object({ name: z.string(), active: z.boolean() }))

async function readTaskHub<T>(
  args: string[],
  parse: (value: unknown) => T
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
    return { ok: true, data: parse(envelope.parse(await run([...args, '--json'])).data) }
  } catch (error) {
    // Command errors may contain company data or credential-bearing configuration.
    const failure: TaskHubFailure =
      error instanceof Error && 'code' in error && error.code === 'ENOENT'
        ? 'cli-missing'
        : 'request-failed'
    return { ok: false, error: failure }
  }
}

export function registerTaskHubHandlers(ipc: IpcHandleRegistrar): void {
  ipc.handle('taskhub:status', () =>
    readTaskHub(['whoami'], (data) => {
      const account = identity.parse(data)
      if (!account.active) {
        throw new Error('TaskHub account is inactive')
      }
      return { name: account.name }
    })
  )
  ipc.handle('taskhub:list', () => readTaskHub(['workbench', 'me'], parseTaskHubWorkbenchAccount))
  ipc.handle('taskhub:timeline', (_event, rawId: unknown) => {
    const id = taskHubId.safeParse(rawId)
    return id.success
      ? readTaskHub(['task', 'timeline', '--id', id.data], (data) =>
          parseTaskHubTimeline(data, id.data)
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
