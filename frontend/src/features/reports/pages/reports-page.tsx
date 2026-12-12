import { Download } from 'lucide-react'
import { useSearchParams } from 'react-router'

import { Button } from '@/components/ui/button'
import { useAccounts } from '@/features/accounts/api'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { clipToToday, trendRange } from '@/features/dashboard/dashboard-period'
import { formatIsoDate, todayInTimeZone } from '@/lib/dates'
import { env } from '@/lib/env'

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
  const { dateFrom, dateTo, currency } = filters
  const currencies = useCurrencyOptions(defaultCurrency, filters.currency)

  const apply = (next: ReportFilters) => {
    setSearchParams(toSearchParams(next, defaults))
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{reports.title}</h1>
          <p className="text-muted-foreground">
            {formatIsoDate(filters.dateFrom)} – {formatIsoDate(filters.dateTo)} · {filters.currency}
          </p>
        </div>
        <Button asChild variant="outline">
          <a href={exportCsvUrl(env.apiUrl, filters)} download>
            <Download aria-hidden />
            {reports.downloadCsv}
          </a>
        </Button>
      </div>

      <ReportFilterBar
        filters={filters}
        currencies={currencies}
        onChange={(changes) => {
          apply({ ...filters, ...changes })
        }}
        onResetRange={() => {
          apply({ ...filters, dateFrom: defaults.dateFrom, dateTo: defaults.dateTo })
        }}
      />

      <CategoryBreakdown filters={filters} />

      <div className="grid gap-4 lg:grid-cols-2">
        <IncomeExpenseCard range={trendRange(today)} currency={currency} />
        <BalanceTrendCard range={clipToToday({ dateFrom, dateTo }, today)} currency={currency} />
      </div>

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
