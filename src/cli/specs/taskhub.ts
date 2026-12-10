import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const TASKHUB_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['taskhub', 'bind'],
    summary: 'Link the current Orca workspace or review conversation with a TaskHub task',
    usage: 'orca taskhub bind <task-id> [--kind task|review] [--worktree <selector>] [--json]',
    allowedFlags: [...CLI_GLOBAL_FLAGS, 'task-id', 'kind', 'worktree'],
    positionalArgs: ['task-id'],
    notes: [
      'Use --kind task to bind your current workspace. --worktree selects a specific workspace.',
      'A task linked to a different workspace must be relocated from its TaskHub details.'
    ]
  },
  {
    path: ['taskhub', 'unbind'],
    summary: 'Detach the current Orca workspace or review conversation from a TaskHub task',
    usage: 'orca taskhub unbind <task-id> [--kind task|review] [--worktree <selector>] [--json]',
    allowedFlags: [...CLI_GLOBAL_FLAGS, 'task-id', 'kind', 'worktree'],
    positionalArgs: ['task-id']
  },
  {
    path: ['taskhub', 'propose-review'],
    summary: 'Stage an acceptance recommendation for the user to confirm',
    usage: 'orca taskhub propose-review <task-id> --file <decision.json> [--json]',
    allowedFlags: [...CLI_GLOBAL_FLAGS, 'task-id', 'file'],
    positionalArgs: ['task-id']
  },
  {
    path: ['taskhub', 'refresh'],
    summary: 'Refresh Orca TaskHub task details, board and linked workspace statuses',
    usage: 'orca taskhub refresh [--json]',
    allowedFlags: [...CLI_GLOBAL_FLAGS],
    notes: [
      'Call after a TaskHub write and successful readback. This does not change TaskHub records.'
    ]
  }
]
