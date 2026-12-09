import { ListChecks } from 'lucide-react'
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
  const { icon: Icon, color } = multiple
    ? { icon: ListChecks, color: 'text-muted-foreground' }
    : taskHubStatusIcon(first.status)
  const statusLabel = (status: string) =>
    status ? taskHubStatus(t, status) : t('taskHub.statusUnavailable', 'Status unavailable')
  const label = multiple
    ? t('taskHub.linkedTaskCount', '{{count}} linked TaskHub tasks', { count: tasks.length })
    : t('taskHub.workspaceStatusTooltip', 'TaskHub · {{status}}', {
        status: statusLabel(first.status)
      })
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn('mr-1.5 inline-flex shrink-0 items-center', color)}
          role="img"
          aria-label={label}
          data-taskhub-workspace-status={multiple ? 'multiple' : first.status}
        >
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
      </TooltipTrigger>
      <TooltipContent side="top">
        {multiple
          ? tasks.map((task) => (
              <div key={task.taskId}>
                {task.code || task.taskId} · {statusLabel(task.status)}
              </div>
            ))
          : label}
      </TooltipContent>
    </Tooltip>
  )
}
