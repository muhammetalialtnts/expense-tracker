import type { ReactNode } from 'react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useMessages } from '@/i18n/language-context'
import { MoneyAmount } from '@/components/money/money-amount'
import { formatMoney } from '@/lib/money'

import type { CurrencyCost } from '../api'

interface CostCardsProps {
  /** One per currency; empty when every subscription is paused. */
  totals: readonly CurrencyCost[]
  /** Shown as zero when there are no totals. */
  defaultCurrency: string
  /** The totals were converted to one currency: marked "≈". */
  isApproximate?: boolean
}

/** Cost per month and per year, and how many active subscriptions that is. */
export function CostCards({ totals, defaultCurrency, isApproximate = false }: CostCardsProps) {
  const { costs } = useMessages().subscriptions
  const amounts = (read: (total: CurrencyCost) => number): ReactNode[] =>
    totals.length === 0
      ? [formatMoney(0, defaultCurrency)]
      : totals.map((total) => (
          <MoneyAmount
            key={total.currency}
            amountMinor={read(total)}
            currency={total.currency}
            isApproximate={isApproximate}
          />
        ))
  const count = totals.reduce((sum, total) => sum + total.subscription_count, 0)

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <CostCard
        title={costs.monthly}
        values={amounts((total) => total.monthly_minor)}
        hint={costs.monthlyHint}
      />
      <CostCard
        title={costs.yearly}
        values={amounts((total) => total.yearly_minor)}
        hint={costs.yearlyHint}
      />
      <CostCard title={costs.active} values={[String(count)]} hint={costs.activeHint} />
    </div>
  )
}

interface CostCardProps {
  title: string
  /** One line each: amounts in different currencies are never added up. */
  values: readonly ReactNode[]
  hint: string
}

function CostCard({ title, values, hint }: CostCardProps) {
  return (
    <Card role="group" aria-label={title}>
      <CardHeader>
        <CardDescription>
          <h2>{title}</h2>
        </CardDescription>
        <CardTitle className="text-2xl font-semibold tabular-nums">
          {values.map((value, index) => (
            <div key={index}>{value}</div>
          ))}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  )
}
