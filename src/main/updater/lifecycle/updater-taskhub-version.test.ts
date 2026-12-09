import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'
import { UpdaterSetup } from './updater-setup'

const { installed, latest, updater, nativeUpdater } = await vi.hoisted(async () => {
  const { EventEmitter } = await import('node:events')
  return {
    installed: { version: '1.4.300-local.1796790910727.ef563806054b' },
    latest: { version: '1.4.300' },
    updater: Object.assign(new EventEmitter(), { setFeedURL: vi.fn(), checkForUpdates: vi.fn() }),
    nativeUpdater: new EventEmitter()
  }
})

vi.mock('electron', () => ({
  app: Object.assign(new EventEmitter(), { isPackaged: true, getVersion: () => installed.version }),
  autoUpdater: nativeUpdater,
  powerMonitor: new EventEmitter()
}))
vi.mock('../../startup/profile-startup/dev-instance-identity', () => ({ isTaskHubDesktop: true }))
vi.mock('../electron-updater-loader', () => ({ loadElectronAutoUpdater: () => updater }))
vi.mock('../mac-install/macos-shipit-scheduling', () => ({ configureMacShipItScheduling: vi.fn() }))
vi.mock('../releases/updater-prerelease-feed', () => ({
  fetchNewerReleaseTagsWithReadiness: async (current: string) => {
    const { compareVersions } = await import('../releases/updater-fallback')
    return compareVersions(latest.version, current) > 0
      ? { state: 'ready', tags: [`v${latest.version}`] }
      : { state: 'no-newer', tags: [], hadChannelCandidates: true }
  }
}))
vi.mock('../releases/updater-latest-stable-release', () => ({
  fetchLatestStableReleaseTag: async () => ({ tag: `v${latest.version}` })
}))
vi.mock('../releases/updater-changelog', () => ({ fetchChangelog: async () => null }))

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  updater.removeAllListeners()
  nativeUpdater.removeAllListeners()
})

it.each([
  ['1.4.300', '1.4.299', 'not-available'],
  ['1.4.300', '1.4.300', 'not-available'],
  ['1.4.300', '1.4.301', 'available'],
  ['1.4.300-rc.1', '1.4.300', 'available']
] as const)('checks a local %s build against official %s', async (baseline, version, state) => {
  vi.useFakeTimers({ now: 0 })
  installed.version = `${baseline}${baseline.includes('-') ? '.' : '-'}local.1796790910727.ef563806054b`
  latest.version = version
  updater.checkForUpdates.mockImplementation(async () => {
    updater.emit('checking-for-update')
    updater.emit('update-available', { version })
  })
  const service = new UpdaterSetup()
  service.setupAutoUpdater(null, { getLastUpdateCheckAt: Date.now })
  service.checkForUpdatesFromMenu()
  await vi.advanceTimersByTimeAsync(0)
  expect(service.getUpdateStatus().state).toBe(state)
})
