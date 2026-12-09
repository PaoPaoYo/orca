import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type { TaskHubReviewProposal } from '../../../../../shared/taskhub/taskhub-review'
import { useTaskHubRead } from './taskhub-resource'

export function TaskHubReviewProposalPanel({
  accountId,
  taskId
}: {
  accountId: string
  taskId: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const read = useCallback(
    () => window.api?.taskHub?.reviewProposal({ accountId, taskId }),
    [accountId, taskId]
  )
  const { result, refresh } = useTaskHubRead(read)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const proposal = result?.ok ? result.data : null
  if (!proposal) {
    if (result && !result.ok) {
      return (
        <Button size="sm" variant="outline" onClick={refresh}>
          {t('taskHub.retryReviewProposal', 'Retry reading review recommendation')}
        </Button>
      )
    }
    return null
  }
  const accepted = proposal.decision.result === 'accepted'
  const decision = accepted
    ? t('taskHub.reviewRecommendAccept', 'Recommend accepting')
    : t('taskHub.reviewRecommendReject', 'Recommend returning')
  const submit = (): void => {
    setSending(true)
    const request = window.api?.taskHub?.submitReview({ accountId, taskId }, proposal.id)
    void Promise.resolve(request)
      .then((response) => {
        if (response?.ok) {
          setConfirming(null)
          refresh()
          toast.success(t('taskHub.reviewSubmitted', 'TaskHub review result verified.'))
        } else {
          toast.error(
            t(
              'taskHub.reviewUnverified',
              'Could not verify submission. Refresh TaskHub before retrying.'
            )
          )
        }
      })
      .catch(() =>
        toast.error(
          t(
            'taskHub.reviewUnverified',
            'Could not verify submission. Refresh TaskHub before retrying.'
          )
        )
      )
      .finally(() => setSending(false))
  }
  return (
    <section className="space-y-2 rounded-md border border-border p-3 text-sm">
      <h3 className="font-medium">{decision}</h3>
      <ReviewDecisionText proposal={proposal} />
      <Button size="sm" onClick={() => setConfirming(proposal.id)}>
        {t('taskHub.reviewConfirm', 'Confirm review result')}
      </Button>
      {confirming === proposal.id ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !sending) {
              setConfirming(null)
            }
          }}
        >
          <DialogContent surface="security" scrollable>
            <DialogHeader>
              <DialogTitle>
                {accepted
                  ? t('taskHub.reviewSubmitAccept', 'Submit acceptance')
                  : t('taskHub.reviewSubmitReject', 'Submit return for changes')}
              </DialogTitle>
              <DialogDescription>
                {t(
                  'taskHub.reviewConfirmDescription',
                  'Submit this exact decision to TaskHub for the current delivery request.'
                )}
              </DialogDescription>
            </DialogHeader>
            <ReviewDecisionText proposal={proposal} />
            <DialogFooter>
              <Button variant="ghost" disabled={sending} onClick={() => setConfirming(null)}>
                {t('taskHub.bindingCancel', 'Cancel')}
              </Button>
              <Button
                variant={accepted ? 'default' : 'destructive'}
                disabled={sending}
                onClick={submit}
              >
                {accepted
                  ? t('taskHub.reviewSubmitAccept', 'Submit acceptance')
                  : t('taskHub.reviewSubmitReject', 'Submit return for changes')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </section>
  )
}

function ReviewDecisionText({ proposal }: { proposal: TaskHubReviewProposal }): React.JSX.Element {
  const { decision } = proposal
  return (
    <div className="space-y-2 text-sm">
      <p className="whitespace-pre-wrap break-words">{decision.comment}</p>
      {decision.result === 'rejected' ? (
        <>
          <p>{decision.rejectType}</p>
          <p className="whitespace-pre-wrap break-words">{decision.remediation}</p>
          <ul className="list-disc pl-5">
            {decision.affectedChecklistItems.map((item) => (
              <li key={item.checklistItemId} className="break-words">
                {item.checklistItemId} · {item.status} · {item.reason}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}
