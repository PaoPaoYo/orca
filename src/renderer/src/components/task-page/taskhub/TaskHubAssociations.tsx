import { Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type { TaskHubConversationLinks } from '../../../../../shared/taskhub/taskhub-binding'
import type { TaskHubResult, TaskHubWorkspace } from '../../../../../shared/taskhub/taskhub-types'
import { TaskHubWorkspaceBindingPanel } from './TaskHubWorkspaceBindingPanel'
import { TaskHubConversationPanel } from './TaskHubConversationPanel'
import { TaskHubWorkspacePanel } from './TaskHubWorkspacePanel'

export function TaskHubAssociations({
  accountId,
  taskId,
  conversations,
  canReview,
  threads,
  directory,
  refreshDirectory
}: {
  accountId: string
  taskId: string
  conversations: TaskHubConversationLinks
  canReview: boolean
  threads: AgentPaneThread[]
  directory?: TaskHubResult<TaskHubWorkspace>
  refreshDirectory: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          <Link2 className="size-4" aria-hidden="true" />
          {t('taskHub.associations', 'Associations')}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        collisionPadding={8}
        className="w-96 max-w-(--radix-popover-content-available-width)"
        aria-label={t('taskHub.associationsTitle', 'Task associations')}
      >
        <div className="scrollbar-sleek max-h-(--radix-popover-content-available-height) divide-y divide-border overflow-y-auto">
          <TaskHubWorkspaceBindingPanel
            accountId={accountId}
            taskId={taskId}
            binding={conversations.workspace}
          />
          <TaskHubConversationPanel
            accountId={accountId}
            taskId={taskId}
            threads={threads}
            conversations={conversations}
            canReview={canReview}
          />
          <TaskHubWorkspacePanel
            result={directory}
            save={async (path) => window.api?.taskHub?.saveWorkspace({ accountId, taskId }, path)}
            refresh={refreshDirectory}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
