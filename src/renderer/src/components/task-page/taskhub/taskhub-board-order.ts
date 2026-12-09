import type { TaskHubTask } from '../../../../../shared/taskhub/taskhub-types'

const BOARD_STATUSES = ['TODO', 'IN_PROGRESS', 'BLOCKED', 'READY_FOR_ACCEPTANCE', 'REJECTED']
export const TASKHUB_OTHER_STATUSES = ['ACCEPTED', 'CANCELED', 'ARCHIVED'] as const
const ATTENTION_RANK = { input: 1, approval: 1, blocked: 3, working: 2, none: 3 }
const PRIORITIES = ['P0', 'P1', 'P2', 'P3']

export type TaskHubBoardCard = {
  task: TaskHubTask
  attention: keyof typeof ATTENTION_RANK
  unread: boolean
  activityAt?: number
}

export function taskHubShowsLiveStatus(status: string): boolean {
  return status === 'TODO' || status === 'IN_PROGRESS' || status === 'BLOCKED'
}

function rank(card: TaskHubBoardCard): number {
  return card.unread ? 0 : ATTENTION_RANK[card.attention]
}

function priority(code: string): number {
  const index = PRIORITIES.indexOf(code)
  return index === -1 ? PRIORITIES.length : index
}

export function groupTaskHubCards<Card extends TaskHubBoardCard>(cards: readonly Card[]) {
  const columns = new Map<string, Card[]>(BOARD_STATUSES.map((status) => [status, []]))
  for (const card of cards) {
    const column = columns.get(card.task.status)
    if (column) {
      column.push(card)
    } else {
      columns.set(card.task.status, [card])
    }
  }
  const ordered = [
    ...BOARD_STATUSES,
    ...[...columns.keys()].filter(
      (status) =>
        !BOARD_STATUSES.includes(status) &&
        !TASKHUB_OTHER_STATUSES.some((other) => other === status)
    ),
    ...TASKHUB_OTHER_STATUSES
  ]
  return ordered.map((status) => ({
    status,
    cards: (columns.get(status) ?? []).sort((left, right) => {
      const leftUpdated = Date.parse(left.task.updatedAt ?? '') || 0
      const rightUpdated = Date.parse(right.task.updatedAt ?? '') || 0
      return (
        rank(left) - rank(right) ||
        (status === 'READY_FOR_ACCEPTANCE'
          ? Number(right.task.roles.includes('acceptor')) -
            Number(left.task.roles.includes('acceptor'))
          : 0) ||
        (Date.parse(left.task.dueAt ?? '') || Infinity) -
          (Date.parse(right.task.dueAt ?? '') || Infinity) ||
        priority(left.task.priority) - priority(right.task.priority) ||
        (right.activityAt || rightUpdated) - (left.activityAt || leftUpdated) ||
        rightUpdated - leftUpdated
      )
    })
  }))
}
