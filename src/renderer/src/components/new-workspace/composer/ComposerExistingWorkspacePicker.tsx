import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'

export function ComposerExistingWorkspacePicker({
  workspaces,
  selectedId,
  onSelect,
  disabled
}: {
  workspaces?: readonly { id: string; label: string; path: string }[]
  selectedId?: string
  onSelect: (id: string) => void
  disabled: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!workspaces || workspaces.length < 2) {
    return null
  }
  return (
    <Select value={selectedId} onValueChange={onSelect} disabled={disabled}>
      <SelectTrigger
        size="sm"
        className="w-full"
        aria-label={t('taskHub.selectExistingWorkspace', 'Choose an existing workspace')}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        {workspaces.map(({ id, label, path }) => (
          <SelectItem key={id} value={id} description={path}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
