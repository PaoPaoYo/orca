import { app } from 'electron'
import {
  isPrereleaseAppVersion,
  isValidAppVersion
} from '../../../shared/app-lifecycle/identity/app-version'
import { isTaskHubDesktop } from '../../startup/profile-startup/dev-instance-identity'

/** Compare the upstream version embedded in a TaskHub local build for release updates. */
export function getInstalledReleaseVersion(version = app.getVersion()): string {
  if (!isTaskHubDesktop) {
    return version
  }
  const match =
    /^(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)([-.])local\.[1-9]\d*\.[0-9A-Za-z-]{1,12}$/.exec(version)
  if (!match) {
    return version
  }
  const [, baseline, separator] = match
  return isValidAppVersion(baseline) && separator === (isPrereleaseAppVersion(baseline) ? '.' : '-')
    ? baseline
    : version
}
