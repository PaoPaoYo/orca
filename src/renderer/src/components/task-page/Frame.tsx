import type { TaskPageComposerActionsModel } from './use-task-page-composer-actions'
import { TaskPageListChrome } from './ListChrome'
import { TaskHubTasks } from './taskhub/TaskHubTasks'
import { TaskPageListBands } from './ListBands'
import { TaskPageContent } from './Content'
import { RailPage, RailPageBody } from '@/components/rail-page/RailPage'
export function TaskPageFrame({
  model
}: {
  model: TaskPageComposerActionsModel
}): React.JSX.Element | null {
  if (model.pageData.showTaskHub) {
    return (
      <RailPage>
        <TaskPageListBands model={model} />
        <RailPageBody>
          <TaskHubTasks
            key={model.pageData.taskHubTaskId}
            initialTaskId={model.pageData.taskHubTaskId}
          />
        </RailPageBody>
      </RailPage>
    )
  }
  return (
    <RailPage>
      <TaskPageListChrome model={model} />
      <RailPageBody>
        <TaskPageContent model={model} />
      </RailPageBody>
    </RailPage>
  )
}
