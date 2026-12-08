import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type {
  TaskHubDetail,
  TaskHubEvent,
  TaskHubRole,
  TaskHubTask,
  TaskHubWorkbench
} from '../../shared/taskhub/taskhub-types'

export const taskHubId = lazyZodSchema(() => z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/))
const taskFields = () => ({ taskCode: z.string(), title: z.string(), status: z.string() })
const workbenchItem = lazyZodSchema(() =>
  z.object({
    ...taskFields(),
    targetId: taskHubId,
    targetType: z.literal('task'),
    roles: z.array(z.string()),
    priority: z.string().nullish(),
    plannedEndAt: z.string().nullish()
  })
)
const workbench = lazyZodSchema(() => z.object({ taskItems: z.array(z.unknown()) }))
const detail = lazyZodSchema(() =>
  z.object({
    ...taskFields(),
    id: taskHubId,
    description: z.string().nullish(),
    acceptanceCriteria: z.string().nullish(),
    ownerName: z.string().nullish(),
    reviewerName: z.string().nullish(),
    primaryScopeName: z.string().nullish(),
    progressPercent: z.number().min(0).max(100).nullish(),
    plannedEndAt: z.string().nullish(),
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
    const {
      targetId,
      taskCode,
      title,
      status,
      roles: memberships,
      priority,
      plannedEndAt
    } = row.data
    const roles = new Set<TaskHubRole>(tasks.get(targetId)?.roles)
    if (memberships.includes('task_owner')) {
      roles.add('task_owner')
    }
    if (memberships.includes('acceptor') && status === 'READY_FOR_ACCEPTANCE') {
      roles.add('acceptor')
    }
    if (roles.size) {
      tasks.set(targetId, {
        id: targetId,
        code: taskCode,
        title,
        status,
        roles: [...roles],
        priority: priority ?? '',
        plannedEndAt: plannedEndAt ?? ''
      })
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
    ownerName: task.ownerName ?? '',
    reviewerName: task.reviewerName ?? '',
    scopeName: task.primaryScopeName ?? '',
    progressPercent: task.progressPercent ?? null,
    plannedEndAt: task.plannedEndAt ?? '',
    checklist: task.checklist ?? []
  }
}

const workbenchAccount = lazyZodSchema(() =>
  z.object({ user: z.object({ id: z.string().min(1) }) })
)

export function parseTaskHubWorkbenchAccount(value: unknown): TaskHubWorkbench {
  return { accountId: workbenchAccount.parse(value).user.id, tasks: parseTaskHubWorkbench(value) }
}

const timeline = lazyZodSchema(() =>
  z.object({
    events: z.array(
      z.object({
        id: z.string(),
        taskId: taskHubId,
        eventType: z.string(),
        occurredAt: z.string(),
        actorName: z.string().nullish(),
        reason: z.string().nullish(),
        toStatus: z.string().nullish()
      })
    )
  })
)

export function parseTaskHubTimeline(value: unknown, taskId: string): TaskHubEvent[] {
  return timeline
    .parse(value)
    .events.filter((event) => event.taskId === taskId)
    .map(({ id, eventType, occurredAt, actorName, reason, toStatus }) => ({
      id,
      type: eventType,
      occurredAt,
      actorName: actorName ?? '',
      reason: reason ?? '',
      toStatus: toStatus ?? ''
    }))
    .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
}
