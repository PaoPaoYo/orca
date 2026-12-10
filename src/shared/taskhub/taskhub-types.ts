import type { TaskHubReviewProposal } from './taskhub-review'
import type {
  TaskHubBinding,
  TaskHubConversationKind,
  TaskHubConversationLinks,
  TaskHubWorkspaceBinding
} from './taskhub-binding'

export type TaskHubRole = 'task_owner' | 'acceptor'

export type TaskHubWorkbench = {
  accountId: string
  tasks: TaskHubTask[]
  conversationLinks: Record<string, TaskHubConversationLinks>
}

export type TaskHubEvent = {
  id: string
  type: string
  occurredAt: string
  actorName: string
  reason: string
  toStatus: string
  label?: string
}

export type TaskHubTask = {
  id: string
  code: string
  title: string
  status: string
  roles: TaskHubRole[]
  priority: string
  plannedEndAt: string
  dueAt?: string
  updatedAt?: string
  ownerName?: string
  reviewerName?: string
  scopeName?: string
  progressPercent?: number
  pendingRevision?: boolean
  takeover?: boolean
}

export type TaskHubDetail = {
  id: string
  code: string
  title: string
  status: string
  description: string
  acceptanceCriteria: string
  ownerName: string
  ownerId: string
  reviewerId: string
  creatorId: string
  scope?: TaskHubScope
  canStart: boolean
  acknowledgedAt: string
  acknowledgementStatus: string
  dueAt: string
  blockedReason: string
  nextAction: string
  reviewerName: string
  scopeName: string
  progressPercent: number | null
  plannedEndAt: string
  checklist: { id: string; title: string; status: string }[]
}

export type TaskHubScope = { type: 'project' | 'asset'; id: string }
export type TaskHubWorkspace = { directory: string | null; suggestedDirectory: string | null }
export type TaskHubWorkspaceContext = TaskHubWorkspace & { links: TaskHubConversationLinks }
export type TaskHubWorkspaceKey = { accountId: string; taskId: string }
export type TaskHubWorkspaceTask = {
  binding: TaskHubWorkspaceBinding
  taskId: string
  code: string
  status: string
  progressPercent: number | null
}

export type TaskHubBusinessRecord = {
  id: string
  status: string
  occurredAt: string
  text: string
  evidence: string[]
}

export type TaskHubBusinessActivity = {
  events: TaskHubEvent[]
  pending: (TaskHubBusinessRecord & { kind: 'clarification' | 'transfer' })[]
  submissions: TaskHubBusinessRecord[]
  reviews: TaskHubBusinessRecord[]
}

export type TaskHubVerification = {
  mode: string
  status: string
  requiredReason: string
  missing: string[]
  records: TaskHubBusinessRecord[]
}

export type TaskHubFailure =
  | 'cli-missing'
  | 'unsupported'
  | 'request-failed'
  | 'wrong-profile'
  | 'binding-changed'
  | 'no-matching-conversation'
  | 'no-matching-workspace'
export type TaskHubResult<T> = { ok: true; data: T } | { ok: false; error: TaskHubFailure }

export type TaskHubApi = {
  onChanged(callback: () => void): () => void
  status(): Promise<TaskHubResult<{ name: string }>>
  list(): Promise<TaskHubResult<TaskHubWorkbench>>
  workspaceTasks(): Promise<TaskHubResult<TaskHubWorkspaceTask[]>>
  detail(id: string): Promise<TaskHubResult<TaskHubDetail>>
  timeline(id: string): Promise<TaskHubResult<TaskHubBusinessActivity>>
  beginReview(input: {
    accountId: string
    taskId: string
    sessionId: string
    workspaceId: string
  }): Promise<TaskHubResult<null>>
  reviewProposal(key: TaskHubWorkspaceKey): Promise<TaskHubResult<TaskHubReviewProposal | null>>
  submitReview(key: TaskHubWorkspaceKey, proposalId: string): Promise<TaskHubResult<string>>
  preparePlanningSession(input: {
    accountId: string
    taskId: string
    sessionId: string
    workspaceId: string
    expected: TaskHubWorkspaceBinding | null
  }): Promise<TaskHubResult<TaskHubDetail>>
  changeConversation(
    key: TaskHubWorkspaceKey,
    kind: Extract<TaskHubConversationKind, 'review'>,
    desired: TaskHubBinding | null,
    expected: TaskHubBinding | null
  ): Promise<TaskHubResult<null>>
  changeTaskWorkspace(
    key: TaskHubWorkspaceKey,
    desired: TaskHubWorkspaceBinding | null,
    expected: TaskHubWorkspaceBinding | null
  ): Promise<TaskHubResult<null>>
  listConversations(): Promise<TaskHubResult<TaskHubBinding[]>>
  migrateBindings(
    accountId: string,
    bindings: { taskId: string; binding: TaskHubBinding }[]
  ): Promise<TaskHubResult<Record<string, TaskHubConversationLinks>>>
  workspace(key: TaskHubWorkspaceKey): Promise<TaskHubResult<TaskHubWorkspaceContext>>
  saveWorkspace(
    key: TaskHubWorkspaceKey,
    directory: string | null
  ): Promise<TaskHubResult<TaskHubWorkspaceContext>>
  checklistRevisions(id: string): Promise<TaskHubResult<TaskHubBusinessRecord[]>>
  verification(id: string): Promise<TaskHubResult<TaskHubVerification>>
}

export const TASKHUB_API_URL = 'https://vpp.shunengpower.com/thb7801/api'
export const TASKHUB_WORKBENCH_URL = 'https://vpp.shunengpower.com/thb7801/workbench/me'

export function taskHubTaskUrl(id: string): string {
  const url = new URL(TASKHUB_WORKBENCH_URL)
  url.searchParams.set('taskId', id)
  return url.href
}
