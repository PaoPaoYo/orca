import { lstat, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { TASKHUB_API_URL } from '../../shared/taskhub/taskhub-types'

const descriptor = lazyZodSchema(() => z.object({ version: z.literal(1), url: z.string() }))
const session = lazyZodSchema(() =>
  z.object({
    authenticated: z.boolean(),
    baseUrl: z.string(),
    user: z.object({ id: z.string() }).nullish()
  })
)
const boardTask = lazyZodSchema(() =>
  z.object({
    id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/),
    identifier: z.string(),
    title: z.string(),
    updatedAt: z.string().nullish(),
    taskhub: z.object({
      status: z.string(),
      ownerId: z.string().nullish(),
      ownerName: z.string().nullish(),
      reviewerName: z.string().nullish(),
      reviewerId: z.string().nullish(),
      primaryScopeName: z.string().nullish(),
      projectName: z.string().nullish(),
      priority: z.string().nullish(),
      riskLevel: z.string().nullish(),
      dueAt: z.string().nullish(),
      progressPercent: z.number().min(0).max(100).nullish(),
      pendingChecklistRevision: z.object({ state: z.string() }).nullish(),
      auto: z.object({ enabled: z.boolean().optional() }).nullish()
    })
  })
)
const board = lazyZodSchema(() => z.object({ tasks: z.array(z.unknown()) }))
export type CompanionBoardTask = z.infer<typeof boardTask>

export function taskHubCompanionRoot(value: unknown): URL {
  const url = new URL(descriptor.parse(value).url)
  if (
    url.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    !url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/[\w-]+\/?$/.test(url.pathname)
  ) {
    throw new Error('Invalid loopback TaskHub companion descriptor')
  }
  if (!url.pathname.endsWith('/')) {
    url.pathname += '/'
  }
  return url
}

async function request(root: URL, route: string): Promise<unknown> {
  const result = await fetch(new URL(`api/local/taskhub/${route}`, root), {
    headers: { 'x-taskboard-client': 'taskctl' },
    redirect: 'error',
    signal: AbortSignal.timeout(8_000)
  })
  if (!result.ok) {
    throw new Error(`TaskHub companion returned ${result.status}`)
  }
  return result.json()
}

export async function openTaskHubCompanion(accountId: string) {
  const configured = process.env.CODEX_TASKBOARD_RUNTIME_FILE
  const path =
    configured ??
    (process.platform === 'darwin'
      ? join(homedir(), 'Library', 'Application Support', 'Taskboard Plugin', 'runtime.json')
      : null)
  if (!path || !isAbsolute(path)) {
    return null
  }
  let source: string
  try {
    const file = await lstat(path)
    if (!file.isFile() || file.size > 4096 || (process.getuid && file.uid !== process.getuid())) {
      throw new Error('Invalid TaskHub companion descriptor file')
    }
    source = await readFile(path, 'utf8')
  } catch (error) {
    if (!configured && error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
  const root = taskHubCompanionRoot(JSON.parse(source))
  const identity = session.parse(await request(root, 'session'))
  if (
    !identity.authenticated ||
    identity.user?.id !== accountId ||
    identity.baseUrl.replace(/\/$/, '') !== TASKHUB_API_URL
  ) {
    return null
  }
  return {
    async boardTasks(
      route: 'board/tasks' | 'board/tasks/archived' | 'board/review-inbox'
    ): Promise<CompanionBoardTask[]> {
      const { tasks } = board.parse(await request(root, route))
      return tasks.flatMap((task) => {
        const parsed = boardTask.safeParse(task)
        return parsed.success ? [parsed.data] : []
      })
    }
  }
}
