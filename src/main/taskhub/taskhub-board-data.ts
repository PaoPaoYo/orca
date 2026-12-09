import type { TaskHubTask, TaskHubWorkbench } from '../../shared/taskhub/taskhub-types'
import { openTaskHubCompanion, type CompanionBoardTask } from './taskhub-companion'

const closedStatuses = new Set(['ACCEPTED', 'CANCELED', 'ARCHIVED'])

function boardMetadata({ taskhub }: CompanionBoardTask): Partial<TaskHubTask> {
  const scope = taskhub.primaryScopeName || taskhub.projectName
  return {
    ...(taskhub.ownerName ? { ownerName: taskhub.ownerName } : {}),
    ...(taskhub.reviewerName ? { reviewerName: taskhub.reviewerName } : {}),
    ...(scope ? { scopeName: scope } : {}),
    ...(taskhub.progressPercent != null ? { progressPercent: taskhub.progressPercent } : {}),
    ...(taskhub.dueAt ? { dueAt: taskhub.dueAt } : {}),
    ...(taskhub.pendingChecklistRevision
      ? {
          pendingRevision: ['pending', 'proposed'].includes(taskhub.pendingChecklistRevision.state)
        }
      : {}),
    ...(taskhub.auto?.enabled ? { takeover: true } : {})
  }
}

export async function enrichTaskHubBoard({
  accountId,
  tasks
}: TaskHubWorkbench): Promise<TaskHubTask[]> {
  const companion = await openTaskHubCompanion(accountId).catch(() => null)
  if (!companion) {
    return tasks
  }
  const [owned, archived, reviewing] = await Promise.all([
    companion.boardTasks('board/tasks').catch(() => []),
    companion.boardTasks('board/tasks/archived').catch(() => []),
    companion.boardTasks('board/review-inbox').catch(() => [])
  ])
  const rows = new Map([...owned, ...archived, ...reviewing].map((row) => [row.id, row]))
  const ids = new Set(tasks.map(({ id }) => id))
  return [
    ...tasks.map((task) => {
      const row = rows.get(task.id)
      if (row?.taskhub.status !== task.status) {
        return task
      }
      const metadata = boardMetadata(row)
      const { dueAt, pendingRevision, ...rest } = metadata
      return {
        ...task,
        ...rest,
        ...(!task.roles.includes('acceptor') &&
        row.taskhub.reviewerId === accountId &&
        task.status === 'READY_FOR_ACCEPTANCE'
          ? { roles: [...task.roles, 'acceptor' as const] }
          : {}),
        ...(task.dueAt || dueAt ? { dueAt: task.dueAt || dueAt } : {}),
        ...((task.pendingRevision ?? pendingRevision) ? { pendingRevision: true } : {})
      }
    }),
    ...[...rows.values()].flatMap((row): TaskHubTask[] => {
      const { taskhub } = row
      const closed = taskhub.ownerId === accountId && closedStatuses.has(taskhub.status)
      const needsReview =
        taskhub.reviewerId === accountId && taskhub.status === 'READY_FOR_ACCEPTANCE'
      if (ids.has(row.id) || (!closed && !needsReview)) {
        return []
      }
      return [
        {
          id: row.id,
          code: row.identifier,
          title: row.title,
          status: taskhub.status,
          roles: [
            ...(taskhub.ownerId === accountId ? ['task_owner' as const] : []),
            ...(needsReview ? ['acceptor' as const] : [])
          ],
          priority: taskhub.priority || taskhub.riskLevel || '',
          plannedEndAt: '',
          updatedAt: row.updatedAt ?? '',
          ...boardMetadata(row)
        }
      ]
    })
  ]
}
