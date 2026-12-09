import {
  taskHubReviewProposal,
  type TaskHubReviewProposal
} from '../../shared/taskhub/taskhub-review'
import { join } from 'node:path'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'
import {
  taskHubBindingSchema,
  sameTaskHubConversation,
  type TaskHubBinding
} from '../../shared/taskhub/taskhub-binding'
import { readFile } from 'node:fs/promises'
import { durableWriteTempPath, writeFileDurable } from '../filesystem/durable-file-write'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { TaskHubScope, TaskHubWorkspace } from '../../shared/taskhub/taskhub-types'

const stateSchema = lazyZodSchema(() =>
  z.object({
    directories: z.record(z.string(), z.string().nullable()),
    suggestions: z.record(z.string(), z.string()),
    bindings: z.record(z.string(), taskHubBindingSchema.nullable()).default({}),
    reviews: z
      .record(
        z.string(),
        z.object({ sessionId: z.string(), proposal: taskHubReviewProposal.nullable() })
      )
      .default({})
  })
)
type State = z.infer<typeof stateSchema>

export class TaskHubDevelopmentStore {
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly path: string) {}

  private async read(): Promise<State> {
    try {
      return stateSchema.parse(JSON.parse(await readFile(this.path, 'utf8')))
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return { directories: {}, suggestions: {}, bindings: {}, reviews: {} }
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

  async bindings(
    accountId: string,
    taskIds: readonly string[]
  ): Promise<Record<string, TaskHubBinding | null>> {
    await this.queue
    const state = await this.read()
    return Object.fromEntries(
      taskIds.flatMap((taskId) => {
        const item = state.bindings[JSON.stringify([accountId, taskId])]
        return item === undefined ? [] : [[taskId, item]]
      })
    )
  }

  saveBinding(
    accountId: string,
    taskId: string,
    desired: TaskHubBinding | null,
    expected: TaskHubBinding | null
  ): Promise<boolean> {
    return this.update((state) => {
      const key = JSON.stringify([accountId, taskId])
      const current = state.bindings[key] ?? null
      const matches =
        current && expected ? sameTaskHubConversation(current, expected) : current === expected
      if (!matches) {
        return false
      }
      state.bindings[key] = desired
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
        if (state.bindings[key] === undefined) {
          state.bindings[key] = binding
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

  beginReview(accountId: string, taskId: string, sessionId: string): Promise<void> {
    return this.update((state) => {
      state.reviews[JSON.stringify([accountId, taskId])] = { sessionId, proposal: null }
    })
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
      if (state.reviews[key]?.proposal?.id !== proposalId) {
        return false
      }
      delete state.reviews[key]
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
