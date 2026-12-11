import { Download } from 'lucide-react'
import { useSearchParams } from 'react-router'

import { Button } from '@/components/ui/button'
import { useAccounts } from '@/features/accounts/api'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { formatIsoDate, todayInTimeZone } from '@/lib/dates'
import { env } from '@/lib/env'

import { CategoryBreakdown } from '../components/category-breakdown'
import { ReportFilterBar } from '../components/report-filter-bar'
import {
  defaultReportFilters,
  exportCsvUrl,
  readReportFilters,
  type ReportFilters,
  toSearchParams,
} from '../report-filters'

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
  // "This month" follows the user's time zone, like the API's own defaults.
  const defaults = defaultReportFilters(todayInTimeZone(timezone), defaultCurrency)
  const filters = readReportFilters(searchParams, defaults)
  const currencies = useCurrencyOptions(defaultCurrency, filters.currency)

  const apply = (next: ReportFilters) => {
    setSearchParams(toSearchParams(next, defaults))
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
          <p className="text-muted-foreground">
            {formatIsoDate(filters.dateFrom)} – {formatIsoDate(filters.dateTo)} · {filters.currency}
          </p>
        </div>
        <Button asChild variant="outline">
          <a href={exportCsvUrl(env.apiUrl, filters)} download>
            <Download aria-hidden />
            Download CSV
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

      <p className="text-sm text-muted-foreground">
        The CSV has every transaction in this date range, in all accounts and currencies, and opens
        in Excel or any spreadsheet.
      </p>
    </div>
  )
}

export function ReportsPage() {
  const { user } = useAuth()
  // Rendered under RequireAuth, so the user is known; this only narrows the type.
  if (!user) return null
  return <ReportsContent timezone={user.timezone} defaultCurrency={user.default_currency} />
}
