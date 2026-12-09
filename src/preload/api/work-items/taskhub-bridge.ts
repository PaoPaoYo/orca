import { ipcRenderer } from 'electron'
import type { TaskHubApi } from '../../../shared/taskhub/taskhub-types'

export const taskHubApi: TaskHubApi = {
  onChanged: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('taskhub:changed', listener)
    return () => ipcRenderer.removeListener('taskhub:changed', listener)
  },
  status: () => ipcRenderer.invoke('taskhub:status'),
  list: () => ipcRenderer.invoke('taskhub:list'),
  beginReview: (input) => ipcRenderer.invoke('taskhub:beginReview', input),
  reviewProposal: (key) => ipcRenderer.invoke('taskhub:reviewProposal', key),
  submitReview: (key, id) => ipcRenderer.invoke('taskhub:submitReview', key, id),
  preparePlanningSession: (input) => ipcRenderer.invoke('taskhub:preparePlanningSession', input),
  bind: (key, binding, expected) => ipcRenderer.invoke('taskhub:bind', key, binding, expected),
  migrateBindings: (accountId, bindings) =>
    ipcRenderer.invoke('taskhub:migrateBindings', accountId, bindings),
  workspace: (key) => ipcRenderer.invoke('taskhub:workspace', key),
  saveWorkspace: (key, directory) => ipcRenderer.invoke('taskhub:saveWorkspace', key, directory),
  checklistRevisions: (id) => ipcRenderer.invoke('taskhub:checklistRevisions', id),
  verification: (id) => ipcRenderer.invoke('taskhub:verification', id),
  timeline: (id) => ipcRenderer.invoke('taskhub:timeline', id),
  detail: (id) => ipcRenderer.invoke('taskhub:detail', id)
}
