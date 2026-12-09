import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { taskHubError } from './taskhub-resource'
import type {
  TaskHubFailure,
  TaskHubResult,
  TaskHubWorkspace
} from '../../../../../shared/taskhub/taskhub-types'

export function TaskHubWorkspacePanel({
  result,
  save,
  refresh
}: {
  result?: TaskHubResult<TaskHubWorkspace>
  save: (directory: string | null) => Promise<TaskHubResult<TaskHubWorkspace> | undefined>
  refresh: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<TaskHubFailure | null>(null)
  const workspace = result?.ok ? result.data : null
  const update = (directory: string | null | undefined): void => {
    setPending(true)
    setError(null)
    const selection =
      directory === undefined ? window.api.repos.pickDirectory() : Promise.resolve(directory)
    void selection
      .then(async (selected) => {
        if (directory === undefined && !selected) {
          return
        }
        const saved = await save(selected)
        if (saved?.ok) {
          refresh()
        } else {
          setError(saved?.error ?? 'request-failed')
        }
      })
      .catch(() => setError('request-failed'))
      .finally(() => setPending(false))
  }
  const errorCode = error ?? (result && !result.ok ? result.error : null)
  return (
    <section className="space-y-2 rounded-md border border-border p-3 text-sm">
      <h3 className="font-medium">{t('taskHub.workspace', 'Task directory')}</h3>
      {!result ? (
        <p className="text-muted-foreground" role="status">
          {t('taskHub.loading', 'Loading TaskHub…')}
        </p>
      ) : null}
      {workspace?.directory ? (
        <p className="break-all font-mono text-xs">{workspace.directory}</p>
      ) : null}
      {workspace?.suggestedDirectory ? (
        <p className="break-all text-xs text-muted-foreground">
          {t('taskHub.suggestedDirectory', 'Suggested directory from this project or asset')}{' '}
          <code>{workspace.suggestedDirectory}</code>
        </p>
      ) : null}
      {errorCode ? (
        <p role="status" className="text-muted-foreground">
          {taskHubError(t, errorCode)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={pending || !result}
          onClick={() => update(undefined)}
        >
          {t('taskHub.chooseDirectory', 'Choose directory')}
        </Button>
        {workspace?.suggestedDirectory ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={() => update(workspace.suggestedDirectory)}
          >
            {t('taskHub.useSuggestedDirectory', 'Use suggestion')}
          </Button>
        ) : null}
        {workspace?.directory ? (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => update(null)}>
            {t('taskHub.removeDirectory', 'Clear saved directory')}
          </Button>
        ) : null}
      </div>
    </section>
  )
}
