import { Download } from 'lucide-react'
import { useSearchParams } from 'react-router'

import { Button } from '@/components/ui/button'
import { useAccounts } from '@/features/accounts/api'
import { useIsAiOn } from '@/features/ai/api'
import { MonthlySummaryCard } from '@/features/assistant/components/monthly-summary-card'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { ConversionStatus } from '@/features/exchange-rates/components/conversion-status'
import { CurrencyViewSwitch } from '@/features/exchange-rates/components/currency-view-switch'
import { cannotShowTotal, mergeConversions } from '@/features/exchange-rates/conversion'
import { useCurrencyView } from '@/features/exchange-rates/currency-view'
import { useBalanceHistory, useMonthlyTimeseries } from '@/features/dashboard/api'
import { clipToToday, trendRange } from '@/features/dashboard/dashboard-period'
import { formatIsoDate, todayInTimeZone } from '@/lib/dates'
import { env } from '@/lib/env'

import { useCategoryBreakdown } from '../api'
import { CategoryBreakdown } from '../components/category-breakdown'
import { ReportFilterBar } from '../components/report-filter-bar'
import { BalanceTrendCard, IncomeExpenseCard } from '../components/trend-cards'
import {
  defaultReportFilters,
  exportCsvUrl,
  readReportFilters,
  type ReportFilters,
  toSearchParams,
} from '../report-filters'
import { useMessages } from '@/i18n/language-context'

/** The user's currency first, then every other currency an account (archived too) is in. */
function useCurrencyOptions(defaultCurrency: string, selected: string): string[] {
  const accounts = useAccounts(true)
  const others = new Set(accounts.data?.data.map((account) => account.currency))
  others.add(selected)
  others.delete(defaultCurrency)
  return [defaultCurrency, ...[...others].sort()]
}

function ReportsContent({
  timezone,
  defaultCurrency,
}: {
  timezone: string
  defaultCurrency: string
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const { reports } = useMessages()
  // "This month" follows the user's time zone, like the API's own defaults.
  const today = todayInTimeZone(timezone)
  const defaults = defaultReportFilters(today, defaultCurrency)
  const filters = readReportFilters(searchParams, defaults)
  const { isConverted } = useCurrencyView(defaultCurrency)
  const isAiOn = useIsAiOn()
  const currencies = useCurrencyOptions(defaultCurrency, filters.currency)
  // The one-total view ignores the currency choice but keeps it, so it is back when switching.
  const queryFilters = isConverted ? { ...filters, currency: defaultCurrency } : filters
  const { dateFrom, dateTo, currency } = queryFilters
  const trendDates = trendRange(today)
  const balanceDates = clipToToday({ dateFrom, dateTo }, today)
  // The same queries the cards run (cached requests). Each covers other dates and amounts, so each
  // can lack the rate of another currency.
  const breakdown = useCategoryBreakdown(queryFilters, isConverted)
  const trend = useMonthlyTimeseries({ ...trendDates, currency, convert: isConverted })
  const balance = useBalanceHistory({ ...balanceDates, currency, convert: isConverted })
  const conversion = mergeConversions([
    breakdown.data?.conversion,
    trend.data?.conversion,
    balance.data?.conversion,
  ])
  const isLoading = breakdown.isPending || trend.isPending || balance.isPending
  const hasAmounts =
    isLoading ||
    Boolean(breakdown.data?.categories.length) ||
    Boolean(trend.data?.points.some((point) => point.income_minor || point.expense_minor)) ||
    Boolean(balance.data?.points.some((point) => point.balance_minor))
  const isTotalMissing = isConverted && !isLoading && cannotShowTotal(conversion, hasAmounts)

  const apply = (next: ReportFilters) => {
    setSearchParams(toSearchParams(next, defaults))
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{reports.title}</h1>
          <p className="text-muted-foreground">
            {formatIsoDate(filters.dateFrom)} – {formatIsoDate(filters.dateTo)} · {currency}
          </p>
        </div>
        <Button asChild variant="outline">
          <a href={exportCsvUrl(env.apiUrl, filters)} download>
            <Download aria-hidden />
            {reports.downloadCsv}
          </a>
        </Button>
      </div>

      <CurrencyViewSwitch defaultCurrency={defaultCurrency} />

      <ReportFilterBar
        filters={filters}
        currencies={currencies}
        showCurrency={!isConverted}
        onChange={(changes) => {
          apply({ ...filters, ...changes })
        }}
        onResetRange={() => {
          apply({ ...filters, dateFrom: defaults.dateFrom, dateTo: defaults.dateTo })
        }}
      />

      {isConverted ? (
        <ConversionStatus
          conversion={conversion}
          currency={defaultCurrency}
          isTotalMissing={isTotalMissing}
        />
      ) : null}

      {isTotalMissing ? null : (
        <>
          <CategoryBreakdown filters={queryFilters} convert={isConverted} />

          <div className="grid gap-4 lg:grid-cols-2">
            <IncomeExpenseCard range={trendDates} currency={currency} convert={isConverted} />
            <BalanceTrendCard range={balanceDates} currency={currency} convert={isConverted} />
          </div>
        </>
      )}

      {isAiOn ? (
        <MonthlySummaryCard currentMonth={today.slice(0, 'YYYY-MM'.length)} timezone={timezone} />
      ) : null}

      <p className="text-sm text-muted-foreground">{reports.csvNote}</p>
    </div>
  )
}

export function ReportsPage() {
  const { user } = useAuth()
  // Rendered under RequireAuth, so the user is known; this only narrows the type.
  if (!user) return null
  return <ReportsContent timezone={user.timezone} defaultCurrency={user.default_currency} />
}
