import { ClipboardList } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { taskHubError, useTaskHubRead } from '@/components/task-page/taskhub/taskhub-resource'
import {
  IntegrationCardDetails,
  IntegrationCardShell
} from '../presentation/integration-card-shell'

const readStatus = () => window.api?.taskHub?.status()

export function TaskHubIntegrationCard(): React.JSX.Element {
  const t = useTranslate()
  const openTaskPage = useAppStore((state) => state.openTaskPage)
  const { result, refresh } = useTaskHubRead(readStatus)
  const connected = result?.ok === true
  return (
    <IntegrationCardShell
      icon={<ClipboardList className="size-5" />}
      name="TaskHub"
      description={t(
        'taskHub.integrationDescription',
        'Browse company tasks using the TaskHub CLI login on this computer.'
      )}
      checking={!result}
      statusLabel={
        connected ? t('taskHub.connected', 'Connected') : t('taskHub.disconnected', 'Not connected')
      }
      statusTone={connected ? 'connected' : 'attention'}
      actions={
        <>
          <Button variant="outline" size="sm" disabled={!result} onClick={refresh}>
            {t('taskHub.check', 'Re-check')}
          </Button>
          {connected ? (
            <Button size="sm" onClick={() => openTaskPage({ showTaskHub: true })}>
              {t('taskHub.openTasks', 'Open tasks')}
            </Button>
          ) : null}
        </>
      }
    >
      {result ? (
        <IntegrationCardDetails>
          <p className="text-xs text-muted-foreground" role="status">
            {result.ok
              ? t('taskHub.account', 'Signed in as {{name}}', { name: result.data.name })
              : taskHubError(t, result.error)}
          </p>
        </IntegrationCardDetails>
      ) : null}
    </IntegrationCardShell>
  )
}
