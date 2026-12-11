import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

import type { CurrencySummary } from '../budget-status'
import { useMessages } from '@/i18n/language-context'

interface BudgetSummaryProps {
  summaries: readonly CurrencySummary[]
}

/** The month's totals, one line per currency (amounts in different currencies are never added). */
export function BudgetSummary({ summaries }: BudgetSummaryProps) {
  const text = useMessages().budgets.summary
  return (
    <section aria-label={text.label} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {summaries.map(({ currency, budgetedMinor, spentMinor, remainingMinor }) => {
        const isOverspent = remainingMinor < 0
        return (
          <dl
            key={currency}
            aria-label={text.totals(currency)}
            className="grid grid-cols-3 gap-2 rounded-xl border bg-card p-4 text-card-foreground"
          >
            <SummaryItem term={text.budgeted} value={formatMoney(budgetedMinor, currency)} />
            <SummaryItem term={text.spent} value={formatMoney(spentMinor, currency)} />
            <SummaryItem
              term={isOverspent ? text.over : text.left}
              value={formatMoney(Math.abs(remainingMinor), currency)}
              isAlert={isOverspent}
            />
          </dl>
        )
      })}
    </section>
  )
}

interface SummaryItemProps {
  term: string
  value: string
  isAlert?: boolean
}

function SummaryItem({ term, value, isAlert = false }: SummaryItemProps) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className={cn('font-medium break-words tabular-nums', isAlert && 'text-destructive')}>
        {value}
      </dd>
    </div>
  )
}
