import { proposeTaskHubReview } from '../../../../../taskhub/taskhub-review-operations'
import {
  TaskHubConversationParams,
  TaskHubReviewProposalParams
} from '../../../../../../shared/rpc-contract/taskhub/taskhub-params'
import { changeTaskHubConversation, requireTaskHubOwner } from './taskhub-conversation'
import { defineMethod } from '../../../core'
import { publishTaskHubRefresh } from '../../../../../taskhub/taskhub-refresh'

export const TASKHUB_METHODS = [
  defineMethod({
    name: 'taskhub.refresh',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async (_params, ctx) => {
      requireTaskHubOwner(ctx)
      return publishTaskHubRefresh()
    }
  }),
  defineMethod({
    name: 'taskhub.bindConversation',
    permission: 'workspace',
    share: 'not-shared',
    params: TaskHubConversationParams,
    handler: (params, ctx) => changeTaskHubConversation(params, ctx, false)
  }),
  defineMethod({
    name: 'taskhub.unbindConversation',
    permission: 'workspace',
    share: 'not-shared',
    params: TaskHubConversationParams,
    handler: (params, ctx) => changeTaskHubConversation(params, ctx, true)
  }),
  defineMethod({
    name: 'taskhub.proposeReview',
    permission: 'workspace',
    share: 'not-shared',
    params: TaskHubReviewProposalParams,
    handler: (params, ctx) => {
      requireTaskHubOwner(ctx)
      return proposeTaskHubReview(params.taskId, params.sessionId, params.decision)
    }
  })
] as const
