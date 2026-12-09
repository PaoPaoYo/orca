import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import {
  DEFAULT_TASKHUB_PROMPTS,
  readTaskHubPrompts,
  saveTaskHubPrompts,
  type TaskHubPrompts
} from '@/lib/taskhub/taskhub-prompts'

export function TaskHubPromptSettings({ onClose }: { onClose: () => void }): React.JSX.Element {
  const t = useTranslate()
  const [prompts, setPrompts] = useState(readTaskHubPrompts)
  const [failed, setFailed] = useState(false)
  const labels: Record<keyof TaskHubPrompts, string> = {
    plan: t('taskHub.planAction', 'Plan with AI'),
    review: t('taskHub.reviewAction', 'Review with AI'),
    followup: t('taskHub.prepareFollowup', 'Prepare with AI')
  }
  const keys = ['plan', 'review', 'followup'] as const
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent scrollable>
        <DialogHeader>
          <DialogTitle>{t('taskHub.promptSettings', 'TaskHub prompt presets')}</DialogTitle>
          <DialogDescription>
            {t(
              'taskHub.promptSettingsDescription',
              'Edit the instructions added when launching a TaskHub agent session.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {keys.map((key) => (
            <div className="space-y-1.5" key={key}>
              <Label htmlFor={`taskhub-preset-${key}`}>{labels[key]}</Label>
              <Textarea
                id={`taskhub-preset-${key}`}
                value={prompts[key]}
                maxLength={8000}
                onChange={(event) =>
                  setPrompts((value) => ({ ...value, [key]: event.target.value }))
                }
              />
            </div>
          ))}
        </div>
        {failed ? (
          <p role="alert" className="text-sm text-destructive">
            {t('taskHub.promptSettingsError', 'Could not save the prompt presets.')}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" onClick={() => setPrompts({ ...DEFAULT_TASKHUB_PROMPTS })}>
            {t('taskHub.promptReset', 'Restore defaults')}
          </Button>
          <Button
            disabled={keys.some((key) => !prompts[key].trim())}
            onClick={() => (saveTaskHubPrompts(prompts) ? onClose() : setFailed(true))}
          >
            {t('taskHub.promptSave', 'Save prompts')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
