import { CalendarCheck } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import { UPCOMING_DAYS, type UpcomingOccurrence, useUpcomingPayments } from '../api'
import { DashboardCard, QueryContent } from './dashboard-card'
import { useMessages } from '@/i18n/language-context'

/** Enough to fill the card next to its neighbours; the full list is on /recurring. */
const MAX_UPCOMING_ROWS = 6

interface UpcomingPaymentsCardProps {
  className?: string
}

export function UpcomingPaymentsCard({ className }: UpcomingPaymentsCardProps) {
  const upcoming = useUpcomingPayments()
  const text = useMessages().dashboard.upcoming
  return (
    <DashboardCard
      title={text.title}
      link={{ to: '/recurring', label: text.all }}
      className={className}
    >
      <QueryContent query={upcoming} loadingLabel={text.loading} errorMessage={text.loadFailed}>
        {({ occurrences }) =>
          occurrences.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CalendarCheck aria-hidden />
                </EmptyMedia>
                <EmptyTitle>{text.emptyTitle}</EmptyTitle>
                <EmptyDescription>{text.emptyDescription(UPCOMING_DAYS)}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <UpcomingList occurrences={occurrences} />
          )
        }
      </QueryContent>
    </DashboardCard>
  )
}

function UpcomingList({ occurrences }: { occurrences: readonly UpcomingOccurrence[] }) {
  const shown = occurrences.slice(0, MAX_UPCOMING_ROWS)
  const hiddenCount = occurrences.length - shown.length
  const { common, dashboard } = useMessages()
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">{dashboard.upcoming.nextDays(UPCOMING_DAYS)}</p>
      <ul className="divide-y">
        {shown.map((occurrence) => (
          <li
            key={`${occurrence.recurring_payment_id}-${occurrence.due_date}`}
            className="flex items-center justify-between gap-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{occurrence.name}</p>
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {formatIsoDate(occurrence.due_date)}
                {occurrence.is_overdue ? (
                  <Badge variant="destructive">{dashboard.upcoming.overdue}</Badge>
                ) : null}
              </p>
            </div>
            <span className="shrink-0 font-medium tabular-nums">
              {formatMoney(
                occurrence.type === 'expense' ? -occurrence.amount_minor : occurrence.amount_minor,
                occurrence.currency,
                { signDisplay: 'always' },
              )}
            </span>
          </li>
        ))}
      </ul>
      {hiddenCount > 0 ? (
        <p className="text-sm text-muted-foreground">{common.andMore(hiddenCount)}</p>
      ) : null}
    </div>
  )
}
