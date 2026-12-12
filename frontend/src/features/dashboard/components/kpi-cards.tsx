import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { MoneyAmount } from '@/components/money/money-amount'
import { cn } from '@/lib/utils'

import { type Summary, useSummary } from '../api'
import {
  type ChangeTone,
  changeTone,
  formatPercentChange,
  type KpiMetric,
} from '../dashboard-display'
import type { DateRange } from '../dashboard-period'
import { CardError } from './dashboard-card'
import { useMessages } from '@/i18n/language-context'

interface KpiCardsProps {
  range: DateRange
  currency: string
  /** One approximate total in `currency` (the default currency) instead of `currency` only. */
  convert: boolean
}

const KPI_METRICS = ['income', 'expense', 'net'] as const satisfies readonly KpiMetric[]

const TONE_CLASSES: Record<ChangeTone, string> = {
  positive: 'text-emerald-700 dark:text-emerald-400',
  negative: 'text-red-700 dark:text-red-400',
  neutral: 'text-muted-foreground',
}

/** Income, expenses and net for the period, each with its change from the previous period. */
export function KpiCards({ range, currency, convert }: KpiCardsProps) {
  const { kpi } = useMessages().dashboard
  const summary = useSummary({ ...range, currency, convert })

  if (summary.isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-3" aria-busy="true" aria-label={kpi.loading}>
        {KPI_METRICS.map((metric) => (
          <Skeleton key={metric} className="h-28 rounded-xl" />
        ))}
      </div>
    )
  }
  if (summary.isError) {
    return (
      <Card>
        <CardContent>
          <CardError
            message={kpi.loadFailed}
            onRetry={() => {
              void summary.refetch()
            }}
          />
        </CardContent>
      </Card>
    )
  }
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {KPI_METRICS.map((metric) => (
        <KpiCard key={metric} metric={metric} summary={summary.data} isApproximate={convert} />
      ))}
    </div>
  )
}

function metricValues(metric: KpiMetric, summary: Summary) {
  const { change } = summary
  switch (metric) {
    case 'income':
      return { amountMinor: summary.income_minor, percent: change.income_percent }
    case 'expense':
      return { amountMinor: summary.expense_minor, percent: change.expense_percent }
    case 'net':
      return { amountMinor: summary.net_minor, percent: change.net_percent }
  }
}

/** The arrow shows the direction; the colour (good or bad) is a second cue, not the only one. */
function ChangeIcon({ percent }: { percent: number | null }) {
  // The "—" text already says there is nothing to compare; a dash icon next to it would repeat it.
  if (percent === null) return null
  if (percent === 0) return <Minus className="size-4" aria-hidden />
  if (percent > 0) return <ArrowUpRight className="size-4" aria-hidden />
  return <ArrowDownRight className="size-4" aria-hidden />
}

interface KpiCardProps {
  metric: KpiMetric
  summary: Summary
  isApproximate: boolean
}

function KpiCard({ metric, summary, isApproximate }: KpiCardProps) {
  const { kpi } = useMessages().dashboard
  const { amountMinor, percent } = metricValues(metric, summary)
  const tone = changeTone(metric, percent)

  return (
    <Card role="group" aria-label={kpi[metric]}>
      <CardHeader>
        <CardDescription>
          <h2>{kpi[metric]}</h2>
        </CardDescription>
        <CardTitle className="text-2xl font-semibold tabular-nums">
          <MoneyAmount
            amountMinor={amountMinor}
            currency={summary.currency}
            isApproximate={isApproximate}
          />
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="flex items-center gap-1 text-sm">
          <span
            className={cn('inline-flex items-center gap-0.5 font-medium', TONE_CLASSES[tone])}
            data-tone={tone}
          >
            <ChangeIcon percent={percent} />
            {formatPercentChange(percent)}
          </span>
          <span className="text-muted-foreground">{kpi.vsPrevious}</span>
        </p>
      </CardContent>
    </Card>
  )
}
