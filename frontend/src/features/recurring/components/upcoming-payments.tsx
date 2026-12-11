import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatSignedAmount } from '@/features/transactions/transaction-display'
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

import type { UpcomingOccurrence, UpcomingPayments as Upcoming } from '../api'
import { useMessages } from '@/i18n/language-context'

interface UpcomingPaymentsProps {
  upcoming: Upcoming
  /**
   * Ids of payments that can be marked as paid (active ones). Only a payment's first listed
   * occurrence gets the button: paying always records the earliest unpaid due date.
   */
  payableIds: ReadonlySet<string>
  onPay: (paymentId: string) => void
}

/** The occurrences of the upcoming window, overdue ones first and highlighted, with totals. */
export function UpcomingPayments({ upcoming, payableIds, onPay }: UpcomingPaymentsProps) {
  const text = useMessages().recurring.upcoming
  const { occurrences, totals } = upcoming
  if (occurrences.length === 0) {
    return <p className="text-sm text-muted-foreground">{text.nothingDue}</p>
  }
  const seen = new Set<string>()
  return (
    <div className="flex flex-col gap-4">
      <ul className="divide-y" aria-label={text.listLabel}>
        {occurrences.map((occurrence) => {
          const id = occurrence.recurring_payment_id
          const canPay = payableIds.has(id) && !seen.has(id)
          seen.add(id)
          return (
            <OccurrenceRow
              key={`${id}-${occurrence.due_date}`}
              occurrence={occurrence}
              onPay={
                canPay
                  ? () => {
                      onPay(id)
                    }
                  : undefined
              }
            />
          )
        })}
      </ul>
      <dl className="flex flex-col gap-1 border-t pt-3 text-sm" aria-label={text.totals}>
        {totals.map((total) => (
          <div key={total.currency} className="flex flex-wrap justify-between gap-x-4">
            <dt className="text-muted-foreground">{text.totalIn(total.currency)}</dt>
            <dd className="flex flex-wrap gap-x-3 font-medium tabular-nums">
              {total.expense_minor > 0 ? (
                <span>{text.out(formatMoney(total.expense_minor, total.currency))}</span>
              ) : null}
              {total.income_minor > 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400">
                  {text.in(formatMoney(total.income_minor, total.currency))}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

interface OccurrenceRowProps {
  occurrence: UpcomingOccurrence
  onPay: (() => void) | undefined
}

function OccurrenceRow({ occurrence, onPay }: OccurrenceRowProps) {
  const { upcoming: text, row } = useMessages().recurring
  const { is_overdue: isOverdue } = occurrence
  return (
    <li
      aria-label={`${occurrence.name}, ${formatIsoDate(occurrence.due_date)}`}
      className={cn(
        'flex items-center gap-3 py-2',
        isOverdue && '-mx-2 rounded-md bg-destructive/5 px-2 dark:bg-destructive/10',
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate">{occurrence.name}</span>
          {isOverdue ? <Badge variant="destructive">{text.overdue}</Badge> : null}
        </div>
        <div
          className={cn(
            'text-sm whitespace-nowrap',
            isOverdue ? 'font-medium text-destructive' : 'text-muted-foreground',
          )}
        >
          {formatIsoDate(occurrence.due_date)}
        </div>
      </div>
      <div className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
        <span
          className={cn(
            'font-medium whitespace-nowrap tabular-nums',
            occurrence.type === 'income' && 'text-emerald-600 dark:text-emerald-400',
          )}
        >
          {formatSignedAmount(occurrence.amount_minor, occurrence.currency, occurrence.type)}
        </span>
        {onPay ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={text.markAsPaidLabel(occurrence.name)}
            onClick={onPay}
          >
            {row.markAsPaid}
          </Button>
        ) : null}
      </div>
    </li>
  )
}
