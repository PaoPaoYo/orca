import {
  Archive,
  CircleCheck,
  CircleMinus,
  CircleX,
  Clock3,
  ListTodo,
  RotateCcw,
  ShieldCheck,
  type LucideIcon
} from 'lucide-react'

const neutral = { icon: ListTodo, color: 'text-muted-foreground' }
const indicators: Record<string, { icon: LucideIcon; color: string }> = {
  TODO: neutral,
  IN_PROGRESS: { icon: Clock3, color: 'text-callout-note' },
  BLOCKED: { icon: CircleMinus, color: 'text-destructive' },
  READY_FOR_ACCEPTANCE: { icon: ShieldCheck, color: 'text-callout-important' },
  ACCEPTED: { icon: CircleCheck, color: 'text-status-success' },
  REJECTED: { icon: RotateCcw, color: 'text-status-warning-text' },
  CANCELED: { icon: CircleX, color: 'text-muted-foreground' },
  ARCHIVED: { icon: Archive, color: 'text-muted-foreground' }
}

export function taskHubStatusIcon(status: string) {
  return Object.hasOwn(indicators, status) ? indicators[status] : neutral
}
