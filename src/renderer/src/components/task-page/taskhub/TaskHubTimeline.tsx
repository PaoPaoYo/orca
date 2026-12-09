import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { Translate } from '@/i18n/use-translate'
import { formatUiRelativeTimeFromDate } from '@/i18n/relative-time-format'
import type {
  TaskHubBusinessActivity,
  TaskHubResult
} from '../../../../../shared/taskhub/taskhub-types'
import { taskHubError, taskHubStatus } from './taskhub-resource'

const INITIAL_EVENT_COUNT = 12

function eventLabel(t: Translate, eventType: string): string {
  switch (eventType) {
    case 'created':
    case 'task_created':
      return t('taskHub.event.created', 'Task created')
    case 'assigned':
    case 'task_assigned':
      return t('taskHub.event.assigned', 'Task assigned')
    case 'start':
    case 'started':
    case 'acknowledge_and_start':
    case 'task_started':
      return t('taskHub.event.started', 'Work started')
    case 'acceptance_submitted':
      return t('taskHub.event.submitted', 'Submitted for acceptance')
    case 'acceptance_rejected':
      return t('taskHub.event.rejected', 'Acceptance returned')
    case 'progress_confirmed':
      return t('taskHub.event.progress', 'Progress confirmed')
    case 'acceptance_accepted':
    case 'task_accepted':
      return t('taskHub.event.accepted', 'Task accepted')
    default:
      return eventType.replaceAll('_', ' ')
  }
}

export function TaskHubTimeline({
  result,
  refresh
}: {
  result?: TaskHubResult<TaskHubBusinessActivity>
  refresh: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [expanded, setExpanded] = useState(false)
  const events = result?.ok ? result.data.events : []
  return (
    <section className="space-y-2 border-t border-border pt-3 text-sm">
      <h3 className="font-medium">{t('taskHub.timeline', 'Task activity')}</h3>
      {!result ? (
        <p className="text-muted-foreground" role="status">
          {t('taskHub.loading', 'Loading TaskHub…')}
        </p>
      ) : null}
      {result && !result.ok ? (
        <div className="space-y-2 text-muted-foreground" role="status">
          <p>{taskHubError(t, result.error)}</p>
          <Button variant="outline" size="sm" onClick={refresh}>
            {t('taskHub.retry', 'Retry')}
          </Button>
        </div>
      ) : null}
      {result?.ok && !events.length ? (
        <p className="text-muted-foreground">
          {t('taskHub.noEvents', 'No task activity recorded.')}
        </p>
      ) : null}
      {events.length ? (
        <ol className="divide-y divide-border">
          {(expanded ? events : events.slice(0, INITIAL_EVENT_COUNT)).map((event) => (
            <li key={event.id} className="space-y-1 py-2">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium">{event.label || eventLabel(t, event.type)}</span>
                {event.toStatus ? (
                  <span className="text-muted-foreground">{taskHubStatus(t, event.toStatus)}</span>
                ) : null}
                {event.actorName ? (
                  <span className="text-muted-foreground">{event.actorName}</span>
                ) : null}
                <time
                  dateTime={event.occurredAt}
                  title={event.occurredAt}
                  className="text-xs text-muted-foreground"
                >
                  {formatUiRelativeTimeFromDate(event.occurredAt, undefined, locale)}
                </time>
              </div>
              {event.reason ? (
                <p className="whitespace-pre-wrap break-words text-muted-foreground">
                  {event.reason}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
      {!expanded && events.length > INITIAL_EVENT_COUNT ? (
        <Button variant="ghost" size="sm" onClick={() => setExpanded(true)}>
          {t('taskHub.showEvents', 'Show all activity')}
        </Button>
      ) : null}
    </section>
  )
}
