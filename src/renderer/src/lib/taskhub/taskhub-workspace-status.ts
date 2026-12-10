import { useEffect } from 'react'
import { create } from 'zustand'
import type { TaskHubApi, TaskHubWorkspaceTask } from '../../../../shared/taskhub/taskhub-types'
import {
  installWindowVisibilityInterval,
  isWindowVisible
} from '@/lib/window-activity/window-visibility-interval'

const EMPTY: readonly TaskHubWorkspaceTask[] = []
const useTaskHubWorkspaceStatus = create<{
  byWorkspace: ReadonlyMap<string, readonly TaskHubWorkspaceTask[]>
}>(() => ({ byWorkspace: new Map() }))

export function useTaskHubWorkspaceTasks(workspaceId: string, hostId: string) {
  return useTaskHubWorkspaceStatus(
    (state) => state.byWorkspace.get(JSON.stringify([hostId, workspaceId])) ?? EMPTY
  )
}

function publish(tasks: TaskHubWorkspaceTask[]) {
  const previous = useTaskHubWorkspaceStatus.getState().byWorkspace
  const byWorkspace = new Map<string, TaskHubWorkspaceTask[]>()
  for (const task of tasks) {
    const key = JSON.stringify([task.binding.hostId, task.binding.workspaceId])
    const group = byWorkspace.get(key)
    if (group) {
      group.push(task)
    } else {
      byWorkspace.set(key, [task])
    }
  }
  const stable = new Map<string, readonly TaskHubWorkspaceTask[]>()
  for (const [key, next] of byWorkspace) {
    const old = previous.get(key)
    stable.set(
      key,
      old?.length === next.length &&
        old.every(
          (task, index) =>
            task.taskId === next[index].taskId &&
            task.code === next[index].code &&
            task.status === next[index].status &&
            task.progressPercent === next[index].progressPercent
        )
        ? old
        : next
    )
  }
  useTaskHubWorkspaceStatus.setState({ byWorkspace: stable })
}

function observeWorkspaceStatus(api: TaskHubApi): () => void {
  let disposed = false
  let revision = 0
  let reading = false
  const refresh = async (): Promise<void> => {
    revision += 1
    if (reading) {
      return
    }
    reading = true
    try {
      let requested: number
      do {
        requested = revision
        const result = await api.workspaceTasks().catch(() => null)
        if (!disposed && requested === revision) {
          publish(result?.ok ? result.data : [])
        }
      } while (!disposed && requested !== revision)
    } finally {
      reading = false
    }
  }
  const unsubscribe = api.onChanged(() => void refresh())
  const stopPolling = installWindowVisibilityInterval({
    run: () => void refresh(),
    intervalMs: 60_000,
    slowWhileUnfocused: true
  })
  if (!isWindowVisible()) {
    void refresh()
  }
  return () => {
    disposed = true
    unsubscribe()
    stopPolling()
  }
}

export function useTaskHubWorkspaceStatusRefresh() {
  useEffect(() => {
    const api = window.api?.taskHub
    return api ? observeWorkspaceStatus(api) : undefined
  }, [])
}
