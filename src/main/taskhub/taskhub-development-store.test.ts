import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { TaskHubDevelopmentStore } from './taskhub-development-store'

it('persists independent task directories and a scope suggestion across concurrent saves and reload', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-taskhub-development-'))
  try {
    const file = join(root, 'taskhub.json')
    const scope = { type: 'project', id: 'project-1' } as const
    const store = new TaskHubDevelopmentStore(file)
    await Promise.all([
      store.saveWorkspace('account-a', 'task-a', scope, '/example/a'),
      store.saveWorkspace('account-a', 'task-b', scope, '/example/b')
    ])
    const reopened = new TaskHubDevelopmentStore(file)
    expect(await reopened.workspace('account-a', 'task-a', scope)).toEqual({
      directory: '/example/a',
      suggestedDirectory: null
    })
    expect(await reopened.workspace('account-a', 'task-c', scope)).toEqual({
      directory: null,
      suggestedDirectory: '/example/b'
    })
    expect(await reopened.workspace('account-b', 'task-c', scope)).toEqual({
      directory: null,
      suggestedDirectory: null
    })
    await reopened.saveWorkspace('account-a', 'task-a', scope, null)
    expect(await reopened.workspace('account-a', 'task-a', scope)).toEqual({
      directory: null,
      suggestedDirectory: null
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it('keeps the original task binding while independently setting and removing a review binding', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-taskhub-links-'))
  try {
    const file = join(root, 'taskhub.json')
    const task = {
      paneKey: 'codex-pane',
      workspaceId: 'workspace',
      hostId: 'local',
      sessionId: 'codex-id',
      title: 'Codex'
    }
    const review = { ...task, hostId: 'remote-host', paneKey: 'claude-pane', title: 'Claude' }
    const store = new TaskHubDevelopmentStore(file)
    await store.migrateBindings('me', [{ taskId: 'task-one', binding: task }])
    expect(await store.changeConversation('me', 'task-one', 'review', review, null)).toBe(true)
    const reopened = new TaskHubDevelopmentStore(file)
    expect(await reopened.conversationLinks('me', ['task-one'])).toEqual({
      'task-one': { task, review }
    })
    expect(await reopened.changeConversation('me', 'task-one', 'review', null, task)).toBe(false)
    expect(await reopened.changeConversation('me', 'task-one', 'review', null, review)).toBe(true)
    expect(await reopened.conversationLinks('me', ['task-one'])).toEqual({
      'task-one': { task, review: null }
    })
    expect(await reopened.conversationLinks('different-account', ['task-one'])).toEqual({})
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
