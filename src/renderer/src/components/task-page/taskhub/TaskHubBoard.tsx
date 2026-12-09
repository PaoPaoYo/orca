import {
  Archive,
  Circle,
  CircleCheck,
  CircleMinus,
  CircleX,
  Clock3,
  RotateCcw,
  ShieldCheck,
  type LucideIcon
} from 'lucide-react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type { TaskHubConversationLinks } from '../../../../../shared/taskhub/taskhub-binding'
import { useTranslate } from '@/i18n/use-translate'
import type { TaskHubTask } from '../../../../../shared/taskhub/taskhub-types'
import { findTaskHubConversation } from './taskhub-conversations'
import {
  groupTaskHubCards,
  TASKHUB_OTHER_STATUSES,
  taskHubShowsLiveStatus
} from './taskhub-board-order'
import { taskHubStatus } from './taskhub-resource'
import { TaskHubCard, taskHubCardSession } from './TaskHubCard'

const indicators: Record<string, { icon: LucideIcon; color: string }> = {
  TODO: { icon: Circle, color: 'text-muted-foreground' },
  IN_PROGRESS: { icon: Clock3, color: 'text-callout-note' },
  BLOCKED: { icon: CircleMinus, color: 'text-destructive' },
  READY_FOR_ACCEPTANCE: { icon: ShieldCheck, color: 'text-callout-important' },
  ACCEPTED: { icon: CircleCheck, color: 'text-status-success' },
  REJECTED: { icon: RotateCcw, color: 'text-status-warning-text' },
  CANCELED: { icon: CircleX, color: 'text-muted-foreground' },
  ARCHIVED: { icon: Archive, color: 'text-muted-foreground' }
}

function statusIndicator(status: string) {
  return Object.hasOwn(indicators, status) ? indicators[status] : indicators.TODO
}

export function TaskHubBoard({
  conversationLinks,
  tasks,
  threads,
  onOpen,
  onWorkflow,
  showBlocked,
  otherOpen,
  onOtherOpenChange
}: {
  conversationLinks: Record<string, TaskHubConversationLinks>
  tasks: readonly TaskHubTask[]
  threads: readonly AgentPaneThread[]
  onOpen: (taskId: string) => void
  onWorkflow: (taskId: string, mode: 'plan' | 'review') => void
  showBlocked: boolean
  otherOpen: boolean
  onOtherOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const sections = groupTaskHubCards(
    tasks.map((task) => {
      const links = conversationLinks[task.id] ?? { task: null, review: null }
      const linkedSessions = [links.task, links.review].filter((item) => item !== null)
      const live = taskHubShowsLiveStatus(task.status)
      const sessions = linkedSessions.map((binding) => {
        const thread = findTaskHubConversation(binding, threads)
        const session = live ? taskHubCardSession(thread) : null
        const unread = live && thread?.unread === true
        return { binding, thread, session, unread }
      })
      const leading =
        sessions.find(({ unread }) => unread) ??
        sessions.find(
          ({ session }) => session?.attention === 'approval' || session?.attention === 'input'
        ) ??
        sessions.find(({ session }) => session?.attention === 'working') ??
        sessions[0]
      return {
        task,
        links,
        binding: leading?.binding ?? null,
        thread: leading?.thread,
        session: leading?.session ?? null,
        attention: leading?.session?.attention ?? 'none',
        unread: leading?.unread === true,
        activityAt: Math.max(0, ...sessions.map(({ thread }) => thread?.latestTimestamp ?? 0))
      }
    })
  )
  const main = sections.filter(
    ({ status }) =>
      (status !== 'BLOCKED' || showBlocked) &&
      !TASKHUB_OTHER_STATUSES.some((other) => other === status)
  )
  const other = sections.filter(({ status }) =>
    TASKHUB_OTHER_STATUSES.some((code) => code === status)
  )
  const renderCards = (cards: (typeof sections)[number]['cards']) =>
    cards.map((card) => (
      <TaskHubCard key={card.task.id} {...card} onOpen={onOpen} onWorkflow={onWorkflow} />
    ))
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 pb-4">
      <Sheet open={otherOpen} onOpenChange={onOtherOpenChange}>
        <SheetContent className="flex flex-col" aria-describedby={undefined}>
          <SheetHeader>
            <SheetTitle>{t('taskHub.otherTasks', 'Other tasks')}</SheetTitle>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
            <Tabs defaultValue="ACCEPTED" className="min-h-0 flex-1">
              <TabsList className="shrink-0 self-start">
                {other.map(({ status, cards }) => (
                  <TabsTrigger key={status} value={status}>
                    {taskHubStatus(t, status)} <span className="tabular-nums">{cards.length}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
              {other.map(({ status, cards }) => (
                <TabsContent key={status} value={status} className="min-h-0">
                  <div className="scrollbar-sleek h-full overflow-auto">
                    {cards.length ? (
                      <ul className="space-y-2">{renderCards(cards)}</ul>
                    ) : (
                      <p className="py-2 text-sm text-muted-foreground">
                        {t('taskHub.empty', 'No matching tasks.')}
                      </p>
                    )}
                  </div>
                </TabsContent>
              ))}
            </Tabs>
          </div>
        </SheetContent>
      </Sheet>
      <div className="scrollbar-sleek flex min-h-0 flex-1 items-stretch gap-3 overflow-x-auto">
        {main.map(({ status, cards }) => {
          const { icon: Icon, color } = statusIndicator(status)
          return (
            <section
              key={status}
              data-taskhub-column={status}
              aria-label={taskHubStatus(t, status)}
              className="flex min-h-0 min-w-60 flex-1 flex-col rounded-md border border-border bg-muted/20"
            >
              <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-3">
                <Icon aria-hidden="true" className={`size-4 shrink-0 ${color}`} />
                <h2 className="truncate text-xs font-semibold">{taskHubStatus(t, status)}</h2>
                {cards.length ? (
                  <span className="text-xs tabular-nums text-muted-foreground">{cards.length}</span>
                ) : null}
              </div>
              <ul className="scrollbar-sleek min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
                {renderCards(cards)}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
