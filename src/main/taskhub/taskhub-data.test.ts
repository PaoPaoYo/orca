import { expect, it } from 'vitest'
import { parseTaskHubWorkbench } from './taskhub-data'

it('uses the canonical task identity and includes only the authenticated user’s actionable roles', () => {
  const item = {
    id: 'workbench-row-id',
    targetId: 'task_001',
    targetType: 'task',
    taskCode: 'TH-DEV-000001',
    title: 'Build a sample',
    status: 'TODO',
    roles: ['task_owner']
  }
  const result = parseTaskHubWorkbench({
    taskItems: [
      item,
      { ...item, targetId: 'task_002', status: 'READY_FOR_ACCEPTANCE', roles: ['acceptor'] },
      { ...item, targetId: 'task_003', roles: ['asset_owner'] },
      { ...item, targetId: 'task_004', roles: ['acceptor'] },
      { ...item, targetId: '--profile=other' }
    ]
  })
  expect(result.map(({ id, roles }) => [id, roles])).toEqual([
    ['task_001', ['task_owner']],
    ['task_002', ['acceptor']]
  ])
})
