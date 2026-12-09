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
    ['FUTURE_STATE', ['new']]
  ])
})
