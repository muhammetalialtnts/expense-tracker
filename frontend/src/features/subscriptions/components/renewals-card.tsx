import { Badge } from '@/components/ui/badge'
import { DashboardCard, QueryContent } from '@/features/dashboard/components/dashboard-card'
import { UPCOMING_DAYS, useUpcomingPayments } from '@/features/recurring/api'
import { useMessages } from '@/i18n/language-context'
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

interface RenewalsCardProps {
  /** Ids of the user's subscriptions: the upcoming view has every recurring payment. */
  subscriptionIds: ReadonlySet<string>
}

/** Subscriptions that renew in the next 30 days, soonest first. */
export function RenewalsCard({ subscriptionIds }: RenewalsCardProps) {
  const { renewals: text } = useMessages().subscriptions
  const upcoming = useUpcomingPayments()
  return (
    <DashboardCard title={text.title}>
      <QueryContent query={upcoming} loadingLabel={text.loading} errorMessage={text.loadFailed}>
        {({ occurrences }) => {
          const renewals = occurrences.filter((item) =>
            subscriptionIds.has(item.recurring_payment_id),
          )
          if (renewals.length === 0) {
            return <p className="text-sm text-muted-foreground">{text.empty(UPCOMING_DAYS)}</p>
          }
          return (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">{text.nextDays(UPCOMING_DAYS)}</p>
              <ul className="divide-y" aria-label={text.title}>
                {renewals.map((renewal) => (
                  <li
                    key={`${renewal.recurring_payment_id}-${renewal.due_date}`}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{renewal.name}</p>
                      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        {formatIsoDate(renewal.due_date)}
                        {renewal.is_overdue ? (
                          <Badge variant="destructive">{text.overdue}</Badge>
                        ) : null}
                      </p>
                    </div>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatMoney(renewal.amount_minor, renewal.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        }}
      </QueryContent>
    </DashboardCard>
  )
}
