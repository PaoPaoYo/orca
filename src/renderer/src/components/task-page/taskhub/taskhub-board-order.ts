import type { TaskHubTask } from '../../../../../shared/taskhub/taskhub-types'

const BOARD_STATUSES = ['TODO', 'IN_PROGRESS', 'BLOCKED', 'READY_FOR_ACCEPTANCE', 'REJECTED']
const ATTENTION_RANK = { input: 1, approval: 1, blocked: 1, working: 2, none: 3 }
const PRIORITIES = ['P0', 'P1', 'P2', 'P3']

export type TaskHubBoardCard = {
  task: TaskHubTask
  attention: keyof typeof ATTENTION_RANK
  unread: boolean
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
  return Array.from(columns, ([status, items]) => ({
    status,
    cards: items.sort(
      (left, right) =>
        rank(left) - rank(right) ||
        Number(right.task.roles.includes('acceptor')) -
          Number(left.task.roles.includes('acceptor')) ||
        (left.task.dueAt || '\uffff').localeCompare(right.task.dueAt || '\uffff') ||
        priority(left.task.priority) - priority(right.task.priority)
    )
  }))
}
