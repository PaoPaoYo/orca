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
  workspaceTasks: () => ipcRenderer.invoke('taskhub:workspaceTasks'),
  beginReview: (input) => ipcRenderer.invoke('taskhub:beginReview', input),
  reviewProposal: (key) => ipcRenderer.invoke('taskhub:reviewProposal', key),
  submitReview: (key, id) => ipcRenderer.invoke('taskhub:submitReview', key, id),
  preparePlanningSession: (input) => ipcRenderer.invoke('taskhub:preparePlanningSession', input),
  changeConversation: (key, kind, desired, expected) =>
    ipcRenderer.invoke('taskhub:changeConversation', key, kind, desired, expected),
  changeTaskWorkspace: (key, desired, expected) =>
    ipcRenderer.invoke('taskhub:changeTaskWorkspace', key, desired, expected),
  listConversations: () => ipcRenderer.invoke('taskhub:listConversations'),
  migrateBindings: (accountId, bindings) =>
    ipcRenderer.invoke('taskhub:migrateBindings', accountId, bindings),
  workspace: (key) => ipcRenderer.invoke('taskhub:workspace', key),
  saveWorkspace: (key, directory) => ipcRenderer.invoke('taskhub:saveWorkspace', key, directory),
  checklistRevisions: (id) => ipcRenderer.invoke('taskhub:checklistRevisions', id),
  verification: (id) => ipcRenderer.invoke('taskhub:verification', id),
  timeline: (id) => ipcRenderer.invoke('taskhub:timeline', id),
  detail: (id) => ipcRenderer.invoke('taskhub:detail', id)
}
