import { BrowserWindow } from 'electron'
import { watch } from 'node:fs'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'
import { TASKHUB_REFRESH_FILE } from './taskhub-refresh'

export function watchTaskHubRefresh(): void {
  const watcher = watch(getCanonicalUserDataPath(), { persistent: false }, (_event, file) => {
    if (file !== TASKHUB_REFRESH_FILE) {
      return
    }
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) {
        window.webContents.send('taskhub:changed')
      }
    }
  })
  watcher.on('error', () => watcher.close())
}
