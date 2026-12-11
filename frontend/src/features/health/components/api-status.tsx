import { useMessages } from '@/i18n/language-context'
import { cn } from '@/lib/utils'

import { useHealthQuery } from '../api'

type Status = 'checking' | 'online' | 'offline'

const DOT_COLORS: Record<Status, string> = {
  checking: 'bg-muted-foreground',
  online: 'bg-emerald-500',
  offline: 'bg-destructive',
}

export function ApiStatus() {
  const { isPending, isError } = useHealthQuery()
  const status: Status = isPending ? 'checking' : isError ? 'offline' : 'online'
  const label = useMessages().shell.apiStatus[status]

  return (
    <div
      role="status"
      className="flex items-center gap-2 px-2 py-1 text-xs text-muted-foreground"
      title={label}
    >
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', DOT_COLORS[status])} />
      <span className="group-data-[collapsible=icon]:hidden">{label}</span>
    </div>
  )
}
