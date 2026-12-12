import { formatApproximateMoney, formatMoney } from '@/lib/money'
import { currentLocale } from '@/i18n/current'

/**
 * Data shapes and formatting helpers shared by the money charts. Charts plot integer minor units
 * directly (the scale is linear, so the shape is the same as in major units); only the text people
 * read is converted, always through `formatMoney`.
 */

/** Sum of integer minor-unit amounts (exact while the total stays a safe integer). */
export function sumMinor(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => total + amount, 0)
}

/**
 * Axis tick → compact money text (`"$1.2K"`). Recharts picks "nice" tick values, which are not
 * always whole minor units; a tick is only a position on the axis, so rounding it is harmless.
 */
export function formatAxisMoney(
  value: unknown,
  currency: string,
  locale?: string,
  isApproximate = false,
): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  const format = isApproximate ? formatApproximateMoney : formatMoney
  return format(Math.round(value), currency, { locale, notation: 'compact' })
}

/** A tooltip/payload value → full money text, or `null` when it is not a whole minor-unit amount. */
export function formatChartMoney(
  value: unknown,
  currency: string,
  locale?: string,
  isApproximate = false,
): string | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return null
  const format = isApproximate ? formatApproximateMoney : formatMoney
  return format(value, currency, { locale })
}

/** `part` as a share of `total` (`"42.5%"`). A ratio for display, not a money calculation. */
export function formatShare(part: number, total: number, locale?: string): string {
  const ratio = total === 0 ? 0 : part / total
  return new Intl.NumberFormat(locale ?? currentLocale(), {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(ratio)
}

/** React `useId()` values contain characters that are not valid in SVG `url(#id)` references. */
export function toSvgId(reactId: string): string {
  return reactId.replace(/[^a-zA-Z0-9_-]/g, '')
}

// Data the charts take: plain values, so any page (dashboard, reports) can feed them.

export interface CategorySpending {
  categoryId: string
  name: string
  /** The category's colour (`#ef4444`), as stored by the API. */
  color: string
  /** Positive amount in minor units. */
  amountMinor: number
}

export interface IncomeExpensePeriod {
  /** Stable key for the period, e.g. `"2026-03"`. */
  period: string
  /** What people read on the axis and in the table, e.g. `"Mar 2026"`. */
  label: string
  incomeMinor: number
  /** Positive amount in minor units. */
  expenseMinor: number
}

export interface BalancePoint {
  /** ISO date (`"2026-03-31"`), the point's stable key. */
  date: string
  /** What people read on the axis and in the table, e.g. `"31 Mar"`. */
  label: string
  /** Balance at that date in minor units; may be negative. */
  balanceMinor: number
}

/** Slices worth drawing: zero (or negative) amounts would only add empty legend rows. */
export function visibleSlices(data: readonly CategorySpending[]): CategorySpending[] {
  return data.filter((slice) => slice.amountMinor > 0).sort((a, b) => b.amountMinor - a.amountMinor)
}

export function hasIncomeOrExpense(data: readonly IncomeExpensePeriod[]): boolean {
  return data.some((period) => period.incomeMinor !== 0 || period.expenseMinor !== 0)
}

/** The subset of a Recharts tooltip payload item the money tooltip reads. */
export interface MoneyTooltipItem {
  name?: unknown
  value?: unknown
  color?: string
  dataKey?: unknown
  payload?: unknown
}

/** The colour of a payload item: the series colour, or the slice `fill` for pie charts. */
export function tooltipItemColor(item: MoneyTooltipItem): string | undefined {
  if (item.color) return item.color
  const { payload } = item
  if (typeof payload === 'object' && payload !== null && 'fill' in payload) {
    return typeof payload.fill === 'string' ? payload.fill : undefined
  }
  return undefined
}
