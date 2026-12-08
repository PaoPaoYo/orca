import { ipcRenderer } from 'electron'
import type { TaskHubApi } from '../../../shared/taskhub/taskhub-types'

export const taskHubApi: TaskHubApi = {
  status: () => ipcRenderer.invoke('taskhub:status'),
  list: () => ipcRenderer.invoke('taskhub:list'),
  detail: (id) => ipcRenderer.invoke('taskhub:detail', id)
}
