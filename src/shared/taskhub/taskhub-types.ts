export type TaskHubRole = 'task_owner' | 'acceptor'

export type TaskHubWorkbench = { accountId: string; tasks: TaskHubTask[] }

export type TaskHubEvent = {
  id: string
  type: string
  occurredAt: string
  actorName: string
  reason: string
  toStatus: string
}

export type TaskHubTask = {
  id: string
  code: string
  title: string
  status: string
  roles: TaskHubRole[]
  priority: string
  plannedEndAt: string
}

export type TaskHubDetail = {
  id: string
  code: string
  title: string
  status: string
  description: string
  acceptanceCriteria: string
  ownerName: string
  reviewerName: string
  scopeName: string
  progressPercent: number | null
  plannedEndAt: string
  checklist: { id: string; title: string; status: string }[]
}

export type TaskHubFailure = 'cli-missing' | 'unsupported' | 'request-failed' | 'wrong-profile'
export type TaskHubResult<T> = { ok: true; data: T } | { ok: false; error: TaskHubFailure }

export type TaskHubApi = {
  status(): Promise<TaskHubResult<{ name: string }>>
  list(): Promise<TaskHubResult<TaskHubWorkbench>>
  detail(id: string): Promise<TaskHubResult<TaskHubDetail>>
  timeline(id: string): Promise<TaskHubResult<TaskHubEvent[]>>
}

export const TASKHUB_API_URL = 'https://vpp.shunengpower.com/thb7801/api'
export const TASKHUB_WORKBENCH_URL = 'https://vpp.shunengpower.com/thb7801/workbench/me'

export function taskHubTaskUrl(id: string): string {
  const url = new URL(TASKHUB_WORKBENCH_URL)
  url.searchParams.set('taskId', id)
  return url.href
}
