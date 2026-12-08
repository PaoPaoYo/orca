import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { TaskHubDetail, TaskHubRole, TaskHubTask } from '../../shared/taskhub/taskhub-types'

export const taskHubId = lazyZodSchema(() => z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/))
const taskFields = () => ({ taskCode: z.string(), title: z.string(), status: z.string() })
const workbenchItem = lazyZodSchema(() =>
  z.object({
    ...taskFields(),
    targetId: taskHubId,
    targetType: z.literal('task'),
    roles: z.array(z.string())
  })
)
const workbench = lazyZodSchema(() => z.object({ taskItems: z.array(z.unknown()) }))
const detail = lazyZodSchema(() =>
  z.object({
    ...taskFields(),
    id: taskHubId,
    description: z.string().nullish(),
    acceptanceCriteria: z.string().nullish(),
    checklist: z
      .array(z.object({ id: z.string(), title: z.string(), status: z.string() }))
      .nullish()
  })
)

export function parseTaskHubWorkbench(value: unknown): TaskHubTask[] {
  const tasks = new Map<string, TaskHubTask>()
  for (const raw of workbench.parse(value).taskItems) {
    const row = workbenchItem.safeParse(raw)
    if (!row.success) {
      continue
    }
    const { targetId, taskCode, title, status, roles: memberships } = row.data
    const roles = new Set<TaskHubRole>(tasks.get(targetId)?.roles)
    if (memberships.includes('task_owner')) {
      roles.add('task_owner')
    }
    if (memberships.includes('acceptor') && status === 'READY_FOR_ACCEPTANCE') {
      roles.add('acceptor')
    }
    if (roles.size) {
      tasks.set(targetId, { id: targetId, code: taskCode, title, status, roles: [...roles] })
    }
  }
  return [...tasks.values()]
}

export function parseTaskHubDetail(value: unknown, id: string): TaskHubDetail {
  const task = detail.parse(value)
  if (task.id !== id) {
    throw new Error('TaskHub returned a different task')
  }
  return {
    id,
    code: task.taskCode,
    title: task.title,
    status: task.status,
    description: task.description ?? '',
    acceptanceCriteria: task.acceptanceCriteria ?? '',
    checklist: task.checklist ?? []
  }
}
