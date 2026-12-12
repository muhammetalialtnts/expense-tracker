import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DateRangeFilter } from '@/features/transactions/components/date-range-filter'

import { REPORT_KINDS, type ReportFilters, type ReportKind } from '../report-filters'
import { useMessages } from '@/i18n/language-context'

interface ReportFilterBarProps {
  filters: ReportFilters
  currencies: readonly string[]
  /** Hidden in the one-total view: every amount is in the default currency then. */
  showCurrency: boolean
  /** Clearing the date range goes back to the default period (this month). */
  onChange: (changes: Partial<ReportFilters>) => void
  onResetRange: () => void
}

function isReportKind(value: string): value is ReportKind {
  return (REPORT_KINDS as readonly string[]).includes(value)
}

export function ReportFilterBar({
  filters,
  currencies,
  showCurrency,
  onChange,
  onResetRange,
}: ReportFilterBarProps) {
  const { common, reports } = useMessages()
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <DateRangeFilter
        dateFrom={filters.dateFrom}
        dateTo={filters.dateTo}
        onChange={({ dateFrom, dateTo }) => {
          if (dateFrom && dateTo) onChange({ dateFrom, dateTo })
          else onResetRange()
        }}
      />
      <Select
        value={filters.kind}
        onValueChange={(kind) => {
          if (isReportKind(kind)) onChange({ kind })
        }}
      >
        <SelectTrigger aria-label={reports.show} className="w-full sm:w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {REPORT_KINDS.map((kind) => (
            <SelectItem key={kind} value={kind}>
              {reports.kinds[kind]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {showCurrency ? (
        <Select
          value={filters.currency}
          onValueChange={(currency) => {
            onChange({ currency })
          }}
        >
          <SelectTrigger aria-label={common.currency} className="w-full sm:w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {currencies.map((currency) => (
              <SelectItem key={currency} value={currency}>
                {currency}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
    </div>
  )
}
