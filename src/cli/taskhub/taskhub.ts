import { readFile } from 'node:fs/promises'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { readInjectedAgentSessionId } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'

function changeBinding(remove: boolean): CommandHandler {
  return async ({ client, flags, json }) => {
    const taskId = getRequiredStringFlag(flags, 'task-id')
    const kind = getOptionalStringFlag(flags, 'kind')
    if (kind !== undefined && kind !== 'task' && kind !== 'review') {
      throw new Error('--kind must be task or review')
    }
    const method = remove ? 'taskhub.unbindConversation' : 'taskhub.bindConversation'
    const receipt = await client.call(method, {
      taskId,
      kind,
      orcaSessionId: readInjectedAgentSessionId(),
      paneKey: process.env.ORCA_PANE_KEY,
      codexThreadId: process.env.CODEX_THREAD_ID
    })
    printResult(receipt, json, () =>
      remove
        ? 'TaskHub conversation detached.'
        : 'Current Orca conversation linked to TaskHub task.'
    )
  }
}

export const TASKHUB_HANDLERS: Record<string, CommandHandler> = {
  'taskhub bind': changeBinding(false),
  'taskhub unbind': changeBinding(true),
  'taskhub propose-review': async ({ client, flags, json }) => {
    const taskId = getRequiredStringFlag(flags, 'task-id')
    const sessionId = readInjectedAgentSessionId()
    if (!sessionId) {
      throw new Error(
        'Open this task from OrcaTaskHub with Review with AI before preparing a decision.'
      )
    }
    const file = getRequiredStringFlag(flags, 'file')
    const decision: unknown = JSON.parse(await readFile(file, 'utf8'))
    const receipt = await client.call('taskhub.proposeReview', { taskId, sessionId, decision })
    printResult(
      receipt,
      json,
      () => 'Review recommendation is ready for user confirmation in TaskHub details.'
    )
  },
  'taskhub refresh': async ({ client, json }) => {
    const receipt = await client.call<{ revision: string }>('taskhub.refresh')
    printResult(receipt, json, () => 'TaskHub views notified.')
  }
}
