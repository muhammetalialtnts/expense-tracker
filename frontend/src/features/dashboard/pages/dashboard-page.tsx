import { useSearchParams } from 'react-router'

import { useAuth } from '@/features/auth/hooks/use-auth'
import { CurrencyViewSwitch } from '@/features/exchange-rates/components/currency-view-switch'
import { ConversionStatus } from '@/features/exchange-rates/components/conversion-status'
import { cannotShowTotal } from '@/features/exchange-rates/conversion'
import { useCurrencyView } from '@/features/exchange-rates/currency-view'
import { formatIsoDate, todayInTimeZone } from '@/lib/dates'

import { useSummary } from '../api'
import { BudgetStatusCard } from '../components/budget-status-card'
import { KpiCards } from '../components/kpi-cards'
import { PeriodSelect } from '../components/period-select'
import { RecentTransactionsCard } from '../components/recent-transactions-card'
import { SpendingByCategoryCard } from '../components/spending-by-category-card'
import { UpcomingPaymentsCard } from '../components/upcoming-payments-card'
import {
  currentMonth,
  DEFAULT_PERIOD,
  type DashboardPeriod,
  parsePeriod,
  PERIOD_PARAM,
  periodRange,
} from '../dashboard-period'
import { useMessages } from '@/i18n/language-context'

function DashboardContent({ timezone, currency }: { timezone: string; currency: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const period = parsePeriod(searchParams.get(PERIOD_PARAM))
  const { dashboard } = useMessages()
  const { isConverted } = useCurrencyView(currency)

  const onPeriodChange = (next: DashboardPeriod) => {
    setSearchParams((params) => {
      if (next === DEFAULT_PERIOD) params.delete(PERIOD_PARAM)
      else params.set(PERIOD_PARAM, next)
      return params
    })
  }

  // "Today" and month boundaries follow the user's time zone, like the API's defaults.
  const today = todayInTimeZone(timezone)
  const range = periodRange(period, today)

  // The same query the KPI cards run (one cached request); it also tells whether rates exist.
  const summary = useSummary({ ...range, currency, convert: isConverted })
  const hasAmounts = summary.data
    ? summary.data.income_minor !== 0 || summary.data.expense_minor !== 0
    : true
  const isTotalMissing = isConverted && cannotShowTotal(summary.data?.conversion, hasAmounts)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{dashboard.title}</h1>
          <p className="text-muted-foreground">
            {formatIsoDate(range.dateFrom)} – {formatIsoDate(range.dateTo)} · {currency}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <CurrencyViewSwitch defaultCurrency={currency} />
          <PeriodSelect value={period} onChange={onPeriodChange} />
        </div>
      </div>

      {isConverted ? (
        <ConversionStatus
          conversion={summary.data?.conversion}
          currency={currency}
          isTotalMissing={isTotalMissing}
        />
      ) : null}

      {isTotalMissing ? null : <KpiCards range={range} currency={currency} convert={isConverted} />}

      {/* Two independent columns, so a short card never leaves a gap next to a tall one. */}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          {isTotalMissing ? null : (
            <SpendingByCategoryCard range={range} currency={currency} convert={isConverted} />
          )}
          <UpcomingPaymentsCard />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <BudgetStatusCard month={currentMonth(today)} />
          <RecentTransactionsCard />
        </div>
      </div>
    </div>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  // Rendered under RequireAuth, so the user is known; this only narrows the type.
  if (!user) return null
  return <DashboardContent timezone={user.timezone} currency={user.default_currency} />
}
