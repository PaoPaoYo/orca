import { expect, it } from 'vitest'
import { groupTaskHubCards, type TaskHubBoardCard } from './taskhub-board-order'

function card(
  id: string,
  status: string,
  attention: TaskHubBoardCard['attention'],
  unread = false
): TaskHubBoardCard {
  return {
    task: {
      id,
      code: id,
      title: id,
      status,
      roles: ['task_owner'],
      priority: 'P2',
      plannedEndAt: ''
    },
    attention,
    unread
  }
}

it('sorts attention within the real platform columns, preserving blocked and future statuses', () => {
  const result = groupTaskHubCards([
    card('working', 'IN_PROGRESS', 'working'),
    card('blocked-task', 'BLOCKED', 'none', true),
    card('waiting', 'IN_PROGRESS', 'input'),
    card('approval', 'IN_PROGRESS', 'approval'),
    card('unread', 'IN_PROGRESS', 'none', true),
    card('new', 'FUTURE_STATE', 'none')
  ])
  expect(result.map(({ status, cards }) => [status, cards.map(({ task }) => task.id)])).toEqual([
    ['TODO', []],
    ['IN_PROGRESS', ['unread', 'waiting', 'approval', 'working']],
    ['BLOCKED', ['blocked-task']],
    ['READY_FOR_ACCEPTANCE', []],
    ['REJECTED', []],
    ['FUTURE_STATE', ['new']],
    ['ACCEPTED', []],
    ['CANCELED', []],
    ['ARCHIVED', []]
  ])
})

it('uses dsh order for review, deadlines, priorities and recent activity', () => {
  const due = (id: string, dueAt: string, updatedAt: string, needsReview = false) => {
    const value = card(id, 'READY_FOR_ACCEPTANCE', 'none')
    return {
      ...value,
      task: {
        ...value.task,
        dueAt,
        updatedAt,
        roles: needsReview ? ['acceptor' as const] : value.task.roles
      }
    }
  }
  const result = groupTaskHubCards([
    due('old', '2026-12-20', '2026-12-07'),
    due('early', '2026-12-19', '2026-12-06'),
    due('recent', '2026-12-20', '2026-12-08'),
    due('needs-review', '', '', true),
    card('closed', 'ARCHIVED', 'none'),
    card('canceled', 'CANCELED', 'none'),
    card('accepted', 'ACCEPTED', 'none')
  ])
  expect(
    result.find(({ status }) => status === 'READY_FOR_ACCEPTANCE')?.cards.map(({ task }) => task.id)
  ).toEqual(['needs-review', 'early', 'recent', 'old'])
  expect(result.slice(-3).map(({ status }) => status)).toEqual(['ACCEPTED', 'CANCELED', 'ARCHIVED'])
})
