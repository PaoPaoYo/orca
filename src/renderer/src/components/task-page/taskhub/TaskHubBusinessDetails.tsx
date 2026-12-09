import { useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { readTaskHubPrompts } from '@/lib/taskhub/taskhub-prompts'
import { useAppStore } from '@/store'
import { buildContainedLinkedContextBlock } from '@/lib/work-items/linked-work-item-context'
import {
  taskHubTaskUrl,
  type TaskHubBusinessActivity,
  type TaskHubBusinessRecord,
  type TaskHubDetail
} from '../../../../../shared/taskhub/taskhub-types'
import { taskHubError, taskHubStatus, useTaskHubRead } from './taskhub-resource'

export function TaskHubBusinessRecords({
  title,
  records
}: {
  title: string
  records: TaskHubBusinessRecord[]
}): React.JSX.Element | null {
  if (!records.length) {
    return null
  }
  return (
    <section className="space-y-2 border-t border-border pt-3 text-sm">
      <h3 className="font-medium">{title}</h3>
      <ul className="divide-y divide-border">
        {records.map((record) => (
          <li key={record.id} className="space-y-1 py-2">
            <div className="flex flex-wrap items-baseline gap-2 text-xs text-muted-foreground">
              <span>{record.status}</span>
              {record.occurredAt ? (
                <time dateTime={record.occurredAt}>{record.occurredAt.slice(0, 10)}</time>
              ) : null}
            </div>
            {record.text ? <p className="whitespace-pre-wrap break-words">{record.text}</p> : null}
            {record.evidence.length ? (
              <p className="whitespace-pre-wrap break-words text-muted-foreground">
                {record.evidence.join('\n')}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function TaskHubBusinessDetails({
  task,
  accountId,
  activity
}: {
  task: TaskHubDetail
  accountId: string
  activity?: TaskHubBusinessActivity
}): React.JSX.Element {
  const t = useTranslate()
  const openModal = useAppStore((state) => state.openModal)
  const readVerification = useCallback(() => window.api?.taskHub?.verification(task.id), [task.id])
  const readRevisions = useCallback(
    () => window.api?.taskHub?.checklistRevisions(task.id),
    [task.id]
  )
  const verification = useTaskHubRead(readVerification)
  const revisions = useTaskHubRead(readRevisions)
  const check = verification.result?.ok ? verification.result.data : null
  const reminder = activity?.events.find(({ type }) => type === 'task_reminded')
  const pending = [
    ...(activity?.pending ?? []),
    ...(revisions.result?.ok
      ? revisions.result.data.map((record) => ({ ...record, kind: 'revision' as const }))
      : [])
  ]
  const openDraft = (title: string, record: TaskHubBusinessRecord): void => {
    const context = buildContainedLinkedContextBlock({
      provider: 'taskhub',
      version: 1,
      renderedText: [task.code, taskHubTaskUrl(task.id), title, record.id, record.text].join('\n')
    })
    openModal('new-workspace-composer', {
      prefilledName: `${task.code} ${title}`,
      initialAgentDraft: `Read the TaskHub skill. Check the current task, record and my permissions. Prepare the proposed action and wait for my confirmation before changing TaskHub.\n\n${readTaskHubPrompts().followup}\n\n${context ?? ''}`,
      telemetrySource: 'sidebar'
    })
  }
  return (
    <>
      <dl className="space-y-2 border-t border-border pt-3 text-sm">
        {task.acknowledgementStatus ? (
          <div>
            <dt className="font-medium">{t('taskHub.acknowledgement', 'Acknowledgement')}</dt>
            <dd className="text-muted-foreground">
              {task.acknowledgementStatus === 'acknowledged'
                ? t('taskHub.acknowledged', 'Acknowledged')
                : task.acknowledgementStatus}
              {task.acknowledgedAt ? ` · ${task.acknowledgedAt.slice(0, 10)}` : ''}
            </dd>
          </div>
        ) : null}
        {task.dueAt ? (
          <div>
            <dt className="font-medium">{t('taskHub.commitment', 'Committed due date')}</dt>
            <dd className="text-muted-foreground">
              <time dateTime={task.dueAt}>{task.dueAt.slice(0, 10)}</time>
            </dd>
          </div>
        ) : null}
        {task.blockedReason ? (
          <div>
            <dt className="font-medium">{t('taskHub.blockedReason', 'Blocked reason')}</dt>
            <dd className="whitespace-pre-wrap break-words">{task.blockedReason}</dd>
          </div>
        ) : null}
        {task.nextAction ? (
          <div>
            <dt className="font-medium">{t('taskHub.nextAction', 'Next action')}</dt>
            <dd className="whitespace-pre-wrap break-words">{task.nextAction}</dd>
          </div>
        ) : null}
        {reminder ? (
          <div>
            <dt className="font-medium">
              {reminder.label || t('taskHub.reminder', 'Latest reminder')}
            </dt>
            <dd className="whitespace-pre-wrap break-words">{reminder.reason}</dd>
            <dd className="text-xs text-muted-foreground">
              {[reminder.actorName, reminder.occurredAt.slice(0, 10)].filter(Boolean).join(' · ')}
            </dd>
          </div>
        ) : null}
      </dl>
      {pending.length || !revisions.result?.ok ? (
        <section className="space-y-2 border-t border-border pt-3 text-sm">
          <h3 className="font-medium">{t('taskHub.pendingItems', 'Pending items')}</h3>
          {pending.map((record) => {
            const title =
              record.kind === 'clarification'
                ? t('taskHub.pendingClarification', 'Clarification')
                : record.kind === 'transfer'
                  ? t('taskHub.pendingTransfer', 'Transfer request')
                  : t('taskHub.pendingRevision', 'Checklist revision')
            const canPrepare =
              record.kind === 'revision'
                ? accountId === task.ownerId
                : accountId === task.creatorId || accountId === task.reviewerId
            return (
              <div
                key={`${record.kind}:${record.id}`}
                className="space-y-1 rounded-md border border-border p-2"
              >
                <p className="font-medium">{title}</p>
                {record.text ? (
                  <p className="whitespace-pre-wrap break-words">{record.text}</p>
                ) : null}
                {canPrepare ? (
                  <Button size="sm" variant="outline" onClick={() => openDraft(title, record)}>
                    {t('taskHub.prepareFollowup', 'Prepare with AI')}
                  </Button>
                ) : null}
              </div>
            )
          })}
          {!revisions.result ? (
            <p className="text-muted-foreground" role="status">
              {t('taskHub.loading', 'Loading TaskHub…')}
            </p>
          ) : null}
          {revisions.result && !revisions.result.ok ? (
            <div role="status" className="space-y-2 text-muted-foreground">
              <p>{taskHubError(t, revisions.result.error)}</p>
              <Button size="sm" variant="outline" onClick={revisions.refresh}>
                {t('taskHub.retry', 'Retry')}
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}
      <section className="space-y-2 border-t border-border pt-3 text-sm">
        <h3 className="font-medium">{t('taskHub.verification', 'Verification')}</h3>
        {!verification.result ? (
          <p className="text-muted-foreground" role="status">
            {t('taskHub.loading', 'Loading TaskHub…')}
          </p>
        ) : null}
        {verification.result && !verification.result.ok ? (
          <div role="status" className="space-y-2 text-muted-foreground">
            <p>{taskHubError(t, verification.result.error)}</p>
            <Button size="sm" variant="outline" onClick={verification.refresh}>
              {t('taskHub.retry', 'Retry')}
            </Button>
          </div>
        ) : null}
        {check ? (
          <>
            <p className="text-muted-foreground">
              {[check.mode, taskHubStatus(t, check.status)].filter(Boolean).join(' · ')}
            </p>
            {check.requiredReason ? <p>{check.requiredReason}</p> : null}
            {check.missing.length ? (
              <ul className="list-disc pl-5">
                {check.missing.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
        {check?.records.length ? (
          <TaskHubBusinessRecords
            title={t('taskHub.verificationRecords', 'Verification records')}
            records={check.records}
          />
        ) : null}
      </section>
      {activity ? (
        <>
          <TaskHubBusinessRecords
            title={t('taskHub.deliveryRecords', 'Acceptance submissions')}
            records={activity.submissions}
          />
          <TaskHubBusinessRecords
            title={t('taskHub.reviewRecords', 'Acceptance reviews')}
            records={activity.reviews}
          />
        </>
      ) : null}
    </>
  )
}
