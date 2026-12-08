import { expect, it } from 'vitest'
import { readTaskHubBinding, saveTaskHubBinding } from './taskhub-local-state'

it('isolates task bindings by account and replaces exactly one binding without losing another', () => {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
    removeItem: (key: string) => {
      values.delete(key)
    }
  }
  const first = {
    paneKey: 'pane-a',
    workspaceId: 'workspace-a',
    hostId: 'local',
    title: 'A',
    sessionId: null
  }
  const second = { ...first, paneKey: 'pane-b' }
  expect(saveTaskHubBinding('u1', 't1', first, storage)).toBe(true)
  saveTaskHubBinding('u2', 't1', second, storage)
  expect(readTaskHubBinding('u1', 't1', storage)).toEqual(first)
  saveTaskHubBinding('u1', 't1', second, storage)
  expect(readTaskHubBinding('u1', 't1', storage)).toEqual(second)
  saveTaskHubBinding('u1', 't1', null, storage)
  expect(readTaskHubBinding('u1', 't1', storage)).toBeNull()
  expect(readTaskHubBinding('u2', 't1', storage)).toEqual(second)
})
