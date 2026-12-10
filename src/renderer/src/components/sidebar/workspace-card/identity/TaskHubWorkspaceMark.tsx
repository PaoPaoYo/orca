import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useTaskHubWorkspaceTasks } from '@/lib/taskhub/taskhub-workspace-status'
import { taskHubStatusIcon } from '@/components/task-page/taskhub/taskhub-status-icon'
import { taskHubStatus } from '@/components/task-page/taskhub/taskhub-resource'

export function TaskHubWorkspaceMark({
  workspaceId,
  hostId
}: {
  workspaceId: string
  hostId: string
}) {
  const t = useTranslate()
  const tasks = useTaskHubWorkspaceTasks(workspaceId, hostId)
  const first = tasks[0]
  if (!first) {
    return null
  }
  const multiple = tasks.length > 1
  const color = multiple ? 'text-muted-foreground' : taskHubStatusIcon(first.status).color
  const progresses = tasks.flatMap(({ progressPercent }) =>
    progressPercent == null ? [] : [progressPercent]
  )
  const min = Math.min(...progresses)
  const max = Math.max(...progresses)
  const progress = progresses.length === 0 ? '—' : min === max ? `${min}%` : `${min}–${max}%`
  const progressLabel = (percent: number | null) =>
    percent == null
      ? t('taskHub.progressUnavailable', 'Progress unavailable')
      : t('taskHub.taskProgress', '{{percent}}% complete', { percent })
  const statusLabel = (status: string) =>
    status ? taskHubStatus(t, status) : t('taskHub.statusUnavailable', 'Status unavailable')
  const label = multiple
    ? t('taskHub.linkedTaskCount', '{{count}} linked TaskHub tasks', { count: tasks.length })
    : t('taskHub.workspaceStatusTooltip', 'TaskHub · {{status}}', {
        status: statusLabel(first.status)
      })
  const detail = `${label} · ${multiple && progresses.length > 0 ? progress : progressLabel(first.progressPercent)}`
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn('mr-1.5 inline-flex shrink-0 items-center', color)}>
          <Badge
            variant="workspaceTaskProgress"
            role="img"
            aria-label={detail}
            data-taskhub-workspace-status={multiple ? 'multiple' : first.status}
          >
            {progress}
          </Badge>
        </span>
      </TooltipTrigger>
      <TooltipContent side="top">
        {multiple
          ? tasks.map((task) => (
              <div key={task.taskId}>
                {task.code || task.taskId} · {statusLabel(task.status)} ·{' '}
                {progressLabel(task.progressPercent)}
              </div>
            ))
          : detail}
      </TooltipContent>
    </Tooltip>
  )
}
