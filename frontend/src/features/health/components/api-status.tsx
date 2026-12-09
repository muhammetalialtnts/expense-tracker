import { cn } from '@/lib/utils'

import { useHealthQuery } from '../api'

type Status = 'checking' | 'online' | 'offline'

const LABELS: Record<Status, string> = {
  checking: 'Checking API…',
  online: 'API online',
  offline: 'API offline',
}

const DOT_COLORS: Record<Status, string> = {
  checking: 'bg-muted-foreground',
  online: 'bg-emerald-500',
  offline: 'bg-destructive',
}

export function ApiStatus() {
  const { isPending, isError } = useHealthQuery()
  const status: Status = isPending ? 'checking' : isError ? 'offline' : 'online'

  return (
    <div
      role="status"
      className="flex items-center gap-2 px-2 py-1 text-xs text-muted-foreground"
      title={LABELS[status]}
    >
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', DOT_COLORS[status])} />
      <span className="group-data-[collapsible=icon]:hidden">{LABELS[status]}</span>
    </div>
  )
}
