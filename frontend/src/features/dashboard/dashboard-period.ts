/**
 * The dashboard's period selector and its date maths. Pure functions on ISO calendar dates
 * (`"2026-03-31"`): "today" is passed in (the user's time zone), so the results are deterministic.
 */

export const DASHBOARD_PERIODS = [
  'this-month',
  'last-month',
  'last-3-months',
  'year-to-date',
] as const

export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number]

export const DEFAULT_PERIOD: DashboardPeriod = 'this-month'

/** The URL query parameter that holds the period (`/?period=last-month`). */
export const PERIOD_PARAM = 'period'

export const PERIOD_LABELS: Record<DashboardPeriod, string> = {
  'this-month': 'This month',
  'last-month': 'Last month',
  'last-3-months': 'Last 3 months',
  'year-to-date': 'Year to date',
}

/** Months shown in the income vs expense chart, whatever the selected period. */
export const TREND_MONTHS = 6

export interface DateRange {
  /** Inclusive ISO date. */
  dateFrom: string
  /** Inclusive ISO date. */
  dateTo: string
}

interface YearMonth {
  year: number
  /** 1–12. */
  month: number
}

function isDashboardPeriod(value: string): value is DashboardPeriod {
  return (DASHBOARD_PERIODS as readonly string[]).includes(value)
}

/** The period in the URL, or the default when it is missing or unknown. */
export function parsePeriod(value: string | null): DashboardPeriod {
  return value !== null && isDashboardPeriod(value) ? value : DEFAULT_PERIOD
}

function parseYearMonth(iso: string): YearMonth {
  const [year = 0, month = 1] = iso.split('-').map(Number)
  return { year, month }
}

/** `{2026, 3}` moved by `-14` months → `{2025, 1}`. */
function addMonths({ year, month }: YearMonth, months: number): YearMonth {
  const index = year * 12 + (month - 1) + months
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

function daysInMonth({ year, month }: YearMonth): number {
  // Day 0 of the next month is the last day of this one; UTC avoids any DST shift.
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

/** `{2026, 3}` → `"2026-03"`, the API's month format (`GET /budgets?month=`). */
export function formatYearMonth({ year, month }: YearMonth): string {
  return `${pad(year, 4)}-${pad(month)}`
}

function firstDay(yearMonth: YearMonth): string {
  return `${formatYearMonth(yearMonth)}-01`
}

function lastDay(yearMonth: YearMonth): string {
  return `${formatYearMonth(yearMonth)}-${pad(daysInMonth(yearMonth))}`
}

/** The month containing `today`, as `"YYYY-MM"`. */
export function currentMonth(today: string): string {
  return formatYearMonth(parseYearMonth(today))
}

/**
 * The date range a period covers. Month-based periods cover whole calendar months (the API's own
 * default is the whole current month), so the comparison with the previous period is like for like.
 */
export function periodRange(period: DashboardPeriod, today: string): DateRange {
  const thisMonth = parseYearMonth(today)
  switch (period) {
    case 'this-month':
      return { dateFrom: firstDay(thisMonth), dateTo: lastDay(thisMonth) }
    case 'last-month': {
      const lastMonth = addMonths(thisMonth, -1)
      return { dateFrom: firstDay(lastMonth), dateTo: lastDay(lastMonth) }
    }
    case 'last-3-months':
      return { dateFrom: firstDay(addMonths(thisMonth, -2)), dateTo: lastDay(thisMonth) }
    case 'year-to-date':
      return { dateFrom: `${pad(thisMonth.year, 4)}-01-01`, dateTo: today }
  }
}

/** The last `TREND_MONTHS` whole months, ending with the current one. */
export function trendRange(today: string): DateRange {
  const thisMonth = parseYearMonth(today)
  return {
    dateFrom: firstDay(addMonths(thisMonth, -(TREND_MONTHS - 1))),
    dateTo: lastDay(thisMonth),
  }
}

/** Balances after today are only today's balance repeated, so the trend stops at today. */
export function clipToToday(range: DateRange, today: string): DateRange {
  // ISO dates compare correctly as strings.
  return range.dateTo > today ? { ...range, dateTo: today } : range
}
