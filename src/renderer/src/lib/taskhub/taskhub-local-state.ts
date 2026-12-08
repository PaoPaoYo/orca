import { z } from 'zod'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'
import type { TaskPageData } from '@/store/slices/ui/ui-slice-contract-core'

const sourcePreference = 'orca.taskhub.last-source.v1'
const bindingSchema = lazyZodSchema(() =>
  z.object({
    paneKey: z.string().min(1),
    workspaceId: z.string().min(1),
    hostId: z.string().min(1),
    title: z.string(),
    sessionId: z.string().nullable()
  })
)
export type TaskHubBinding = z.infer<typeof bindingSchema>
type StorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function rememberTaskHubSource(selected: boolean): void {
  try {
    if (selected) {
      localStorage.setItem(sourcePreference, 'taskhub')
    } else {
      localStorage.removeItem(sourcePreference)
    }
  } catch {
    // Storage may be unavailable on restricted clients.
  }
}

export function restoreTaskHubSource(data: TaskPageData): TaskPageData {
  if (Object.keys(data).length || !globalThis.window?.api?.taskHub) {
    return data
  }
  try {
    return localStorage.getItem(sourcePreference) === 'taskhub' ? { showTaskHub: true } : data
  } catch {
    return data
  }
}

function bindingKey(accountId: string, taskId: string): string {
  return `orca.taskhub.binding.v1:${JSON.stringify([accountId, taskId])}`
}

export function readTaskHubBinding(
  accountId: string,
  taskId: string,
  storage?: StorageAccess
): TaskHubBinding | null {
  try {
    const stored = (storage ?? localStorage).getItem(bindingKey(accountId, taskId))
    const result = bindingSchema.safeParse(stored ? JSON.parse(stored) : null)
    return result.success ? result.data : null
  } catch {
    return null
  }
}

export function saveTaskHubBinding(
  accountId: string,
  taskId: string,
  binding: TaskHubBinding | null,
  storage?: StorageAccess
): boolean {
  try {
    const target = storage ?? localStorage
    const key = bindingKey(accountId, taskId)
    if (binding) {
      target.setItem(key, JSON.stringify(bindingSchema.parse(binding)))
    } else {
      target.removeItem(key)
    }
    return true
  } catch {
    return false
  }
}
