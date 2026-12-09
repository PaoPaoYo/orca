import {
  taskHubReviewProposal,
  type TaskHubReviewProposal
} from '../../shared/taskhub/taskhub-review'
import { join } from 'node:path'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'
import {
  taskHubBindingSchema,
  sameTaskHubConversation,
  sameTaskHubWorkspace,
  taskHubWorkspaceBinding,
  taskHubWorkspaceBindingSchema,
  type TaskHubBinding,
  type TaskHubConversationKind,
  type TaskHubConversationLinks,
  type TaskHubWorkspaceBinding
} from '../../shared/taskhub/taskhub-binding'
import { readFile } from 'node:fs/promises'
import { durableWriteTempPath, writeFileDurable } from '../filesystem/durable-file-write'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { chatPaneKeySessionId } from '../../shared/agent-session/view/chat-pane-address'
import type { TaskHubScope, TaskHubWorkspace } from '../../shared/taskhub/taskhub-types'

const stateSchema = lazyZodSchema(() =>
  z.object({
    directories: z.record(z.string(), z.string().nullable()),
    suggestions: z.record(z.string(), z.string()),
    bindings: z.record(z.string(), taskHubBindingSchema.nullable()).default({}),
    workspaceBindings: z.record(z.string(), taskHubWorkspaceBindingSchema.nullable()).default({}),
    reviewBindings: z.record(z.string(), taskHubBindingSchema.nullable()).default({}),
    reviews: z
      .record(
        z.string(),
        z.object({ sessionId: z.string(), proposal: taskHubReviewProposal.nullable() })
      )
      .default({})
  })
)
const bindingKeySchema = lazyZodSchema(() => z.tuple([z.string(), z.string()]))
type State = z.infer<typeof stateSchema>

function readConversationLinks(state: State, key: string): TaskHubConversationLinks {
  const legacy = state.bindings[key]
  const workspace = Object.hasOwn(state.workspaceBindings, key)
    ? (state.workspaceBindings[key] ?? null)
    : legacy
      ? taskHubWorkspaceBinding(legacy)
      : null
  return { workspace, review: state.reviewBindings[key] ?? null }
}

function matchesConversation(
  current: TaskHubBinding | null,
  expected: TaskHubBinding | null
): boolean {
  return current && expected ? sameTaskHubConversation(current, expected) : current === expected
}

export class TaskHubDevelopmentStore {
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly path: string) {}

  private async read(): Promise<State> {
    try {
      return stateSchema.parse(JSON.parse(await readFile(this.path, 'utf8')))
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return {
          directories: {},
          suggestions: {},
          bindings: {},
          workspaceBindings: {},
          reviewBindings: {},
          reviews: {}
        }
      }
      throw error
    }
  }

  async workspace(
    accountId: string,
    taskId: string,
    scope?: TaskHubScope
  ): Promise<TaskHubWorkspace> {
    await this.queue
    const state = await this.read()
    const directory = state.directories[JSON.stringify([accountId, taskId])]
    const suggestionKey = scope ? JSON.stringify([accountId, scope.type, scope.id]) : null
    return {
      directory: directory ?? null,
      suggestedDirectory:
        directory === undefined && suggestionKey ? (state.suggestions[suggestionKey] ?? null) : null
    }
  }

  async conversationLinks(
    accountId: string,
    taskIds: readonly string[]
  ): Promise<Record<string, TaskHubConversationLinks>> {
    await this.queue
    const state = await this.read()
    return Object.fromEntries(
      taskIds.flatMap((taskId) => {
        const key = JSON.stringify([accountId, taskId])
        return Object.hasOwn(state.reviewBindings, key) ||
          Object.hasOwn(state.workspaceBindings, key) ||
          Object.hasOwn(state.bindings, key)
          ? [[taskId, readConversationLinks(state, key)]]
          : []
      })
    )
  }

  async linkedWorkspaces(accountId?: string): Promise<Record<string, TaskHubWorkspaceBinding>> {
    await this.queue
    const state = await this.read()
    const keys = new Set([...Object.keys(state.bindings), ...Object.keys(state.workspaceBindings)])
    return Object.fromEntries(
      [...keys].flatMap((key) => {
        if (!key.startsWith('[')) {
          return []
        }
        const parsed = bindingKeySchema.safeParse(JSON.parse(key))
        if (!parsed.success) {
          return []
        }
        const [owner, taskId] = parsed.data
        const { workspace } = readConversationLinks(state, key)
        return workspace && (accountId === undefined || accountId === owner)
          ? [[taskId, workspace]]
          : []
      })
    )
  }

  changeTaskWorkspace(
    accountId: string,
    taskId: string,
    desired: TaskHubWorkspaceBinding | null,
    expected: TaskHubWorkspaceBinding | null
  ): Promise<boolean> {
    return this.update((state) => {
      const key = JSON.stringify([accountId, taskId])
      if (!sameTaskHubWorkspace(readConversationLinks(state, key).workspace, expected)) {
        return false
      }
      state.workspaceBindings[key] = desired
      return true
    })
  }

  changeConversation(
    accountId: string,
    taskId: string,
    _kind: Extract<TaskHubConversationKind, 'review'>,
    desired: TaskHubBinding | null,
    expected: TaskHubBinding | null,
    checkTaskWorkspace = false
  ): Promise<boolean> {
    return this.update((state) => {
      const key = JSON.stringify([accountId, taskId])
      const target = state.reviewBindings
      const { workspace } = readConversationLinks(state, key)
      if (
        !matchesConversation(target[key] ?? null, expected) ||
        (checkTaskWorkspace && workspace && !sameTaskHubWorkspace(workspace, desired))
      ) {
        return false
      }
      target[key] = desired
      const sessionId = desired && chatPaneKeySessionId(desired.paneKey)
      if (!sessionId) {
        delete state.reviews[key]
      } else if (state.reviews[key]?.sessionId !== sessionId) {
        state.reviews[key] = { sessionId, proposal: null }
      }
      return true
    })
  }

  async migrateBindings(
    accountId: string,
    bindings: { taskId: string; binding: TaskHubBinding }[]
  ): Promise<void> {
    await this.update((state) => {
      for (const { taskId, binding } of bindings) {
        const key = JSON.stringify([accountId, taskId])
        if (!Object.hasOwn(state.workspaceBindings, key) && !Object.hasOwn(state.bindings, key)) {
          state.workspaceBindings[key] = taskHubWorkspaceBinding(binding)
        }
      }
    })
  }

  saveWorkspace(
    accountId: string,
    taskId: string,
    scope: TaskHubScope | undefined,
    directory: string | null
  ): Promise<void> {
    return this.update((state) => {
      state.directories[JSON.stringify([accountId, taskId])] = directory
      if (directory && scope) {
        state.suggestions[JSON.stringify([accountId, scope.type, scope.id])] = directory
      }
    })
  }

  async review(accountId: string, taskId: string) {
    await this.queue
    const state = await this.read()
    return state.reviews[JSON.stringify([accountId, taskId])] ?? null
  }

  saveReviewProposal(
    accountId: string,
    taskId: string,
    proposal: TaskHubReviewProposal
  ): Promise<boolean> {
    return this.update((state) => {
      const review = state.reviews[JSON.stringify([accountId, taskId])]
      if (!review || review.sessionId !== proposal.sessionId) {
        return false
      }
      review.proposal = proposal
      return true
    })
  }

  clearReviewProposal(accountId: string, taskId: string, proposalId: string): Promise<boolean> {
    return this.update((state) => {
      const key = JSON.stringify([accountId, taskId])
      const review = state.reviews[key]
      if (review?.proposal?.id !== proposalId) {
        return false
      }
      review.proposal = null
      return true
    })
  }

  private update<T>(fn: (state: State) => T): Promise<T> {
    const save = this.queue.then(async () => {
      const state = await this.read()
      const result = fn(state)
      if (result !== false) {
        await writeFileDurable(
          durableWriteTempPath(this.path),
          this.path,
          JSON.stringify(state),
          0o600
        )
      }
      return result
    })
    this.queue = save.catch(() => {})
    return save
  }
}

let developmentStore: TaskHubDevelopmentStore | undefined

export function getTaskHubDevelopmentStore(): TaskHubDevelopmentStore {
  return (developmentStore ??= new TaskHubDevelopmentStore(
    join(getCanonicalUserDataPath(), 'taskhub-development.json')
  ))
}
