import { periodRange } from '@/features/dashboard/dashboard-period'
import { isIsoDate } from '@/lib/dates'

/** The report's filters live in the URL (`?from&to&kind&currency`), so a report can be shared. */

export const REPORT_KINDS = ['expense', 'income'] as const
export type ReportKind = (typeof REPORT_KINDS)[number]

export const KIND_LABELS: Record<ReportKind, string> = {
  expense: 'Expenses',
  income: 'Income',
}

export interface ReportFilters {
  /** Inclusive ISO date. */
  dateFrom: string
  /** Inclusive ISO date. */
  dateTo: string
  kind: ReportKind
  currency: string
}

const PARAM = { from: 'from', to: 'to', kind: 'kind', currency: 'currency' } as const
const DEFAULT_KIND: ReportKind = 'expense'
const CURRENCY_PATTERN = /^[A-Z]{3}$/

/** What a report shows with nothing in the URL: this month's expenses in the user's currency. */
export function defaultReportFilters(today: string, defaultCurrency: string): ReportFilters {
  return { ...periodRange('this-month', today), kind: DEFAULT_KIND, currency: defaultCurrency }
}

/** URL → filters. Anything missing or invalid falls back to the default, never to an error. */
export function readReportFilters(params: URLSearchParams, defaults: ReportFilters): ReportFilters {
  const from = params.get(PARAM.from) ?? ''
  const to = params.get(PARAM.to) ?? ''
  // ISO dates compare correctly as strings.
  const hasRange = isIsoDate(from) && isIsoDate(to) && from <= to
  const kind = params.get(PARAM.kind)
  const currency = params.get(PARAM.currency) ?? ''
  return {
    dateFrom: hasRange ? from : defaults.dateFrom,
    dateTo: hasRange ? to : defaults.dateTo,
    kind: kind === 'income' ? 'income' : DEFAULT_KIND,
    currency: CURRENCY_PATTERN.test(currency) ? currency : defaults.currency,
  }
}

/** Filters → URL, leaving out whatever equals the default so plain `/reports` stays "now". */
export function toSearchParams(filters: ReportFilters, defaults: ReportFilters): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.dateFrom !== defaults.dateFrom || filters.dateTo !== defaults.dateTo) {
    params.set(PARAM.from, filters.dateFrom)
    params.set(PARAM.to, filters.dateTo)
  }
  if (filters.kind !== defaults.kind) params.set(PARAM.kind, filters.kind)
  if (filters.currency !== defaults.currency) params.set(PARAM.currency, filters.currency)
  return params
}

/**
 * Link to the CSV of every transaction in the report's date range. A plain link (not `fetch`) so
 * the browser downloads the file itself; the session cookie goes with it.
 */
export function exportCsvUrl(apiUrl: string, filters: Pick<ReportFilters, 'dateFrom' | 'dateTo'>) {
  const query = new URLSearchParams({ date_from: filters.dateFrom, date_to: filters.dateTo })
  return `${apiUrl}/api/v1/transactions/export.csv?${query.toString()}`
}
