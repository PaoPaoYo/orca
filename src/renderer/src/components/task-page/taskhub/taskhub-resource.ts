import { useEffect, useState } from 'react'
import type { Translate } from '@/i18n/use-translate'
import type { TaskHubFailure, TaskHubResult } from '../../../../../shared/taskhub/taskhub-types'

function taskHubReadFailure(error: TaskHubFailure): TaskHubResult<never> {
  return { ok: false, error }
}

export function useTaskHubRead<T>(read: () => Promise<TaskHubResult<T>> | undefined) {
  const [revision, setRevision] = useState(0)
  const [loaded, setLoaded] = useState<{
    read: typeof read
    revision: number
    result: TaskHubResult<T>
  }>()
  useEffect(() => {
    let cancelled = false
    const complete = (result: TaskHubResult<T>): void => {
      if (!cancelled) {
        setLoaded({ read, revision, result })
      }
    }
    const request = read()
    if (request) {
      void request.then(complete, () => complete(taskHubReadFailure('request-failed')))
    } else {
      complete(taskHubReadFailure('unsupported'))
    }
    return () => {
      cancelled = true
    }
  }, [read, revision])
  useEffect(() => window.api?.taskHub?.onChanged(() => setRevision((value) => value + 1)), [])
  return {
    result: loaded?.read === read ? loaded.result : undefined,
    refreshing: loaded?.revision !== revision,
    refresh: () => setRevision((value) => value + 1)
  }
}

export function taskHubError(t: Translate, error: TaskHubFailure): string {
  switch (error) {
    case 'cli-missing':
      return t('taskHub.cliMissing', 'Install the company TaskHub CLI on this computer first.')
    case 'unsupported':
      return t(
        'taskHub.unsupported',
        'TaskHub is available on the Orca Mac and Linux desktop apps.'
      )
    case 'wrong-profile':
      return t(
        'taskHub.wrongProfile',
        'Select your company TaskHub profile in the CLI and try again.'
      )
    case 'binding-changed':
      return t(
        'taskHub.bindingChanged',
        'This task’s conversation binding changed. Refresh and try again.'
      )
    case 'no-matching-conversation':
      return t('taskHub.noMatchingConversation', 'No matching Orca conversation was found.')
    case 'no-matching-workspace':
      return t('taskHub.noMatchingWorkspace', 'No matching Orca workspace.')
    case 'request-failed':
      return t(
        'taskHub.requestFailed',
        'Could not read TaskHub. Check your TaskHub CLI login and network, then try again.'
      )
  }
}

export function taskHubStatus(t: Translate, status: string): string {
  switch (status) {
    case 'TODO':
      return t('taskHub.state.TODO', 'To start')
    case 'IN_PROGRESS':
      return t('taskHub.state.IN_PROGRESS', 'In progress')
    case 'BLOCKED':
      return t('taskHub.state.BLOCKED', 'Blocked')
    case 'READY_FOR_ACCEPTANCE':
      return t('taskHub.state.READY_FOR_ACCEPTANCE', 'Awaiting acceptance')
    case 'REJECTED':
      return t('taskHub.state.REJECTED', 'Rejected')
    case 'ACCEPTED':
      return t('taskHub.state.ACCEPTED', 'Accepted')
    case 'CANCELED':
      return t('taskHub.state.CANCELED', 'Canceled')
    case 'ARCHIVED':
      return t('taskHub.state.ARCHIVED', 'Archived')
    default:
      return status
  }
}
