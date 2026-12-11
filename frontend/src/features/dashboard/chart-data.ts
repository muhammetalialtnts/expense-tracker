import type {
  BalancePoint,
  CategorySpending,
  IncomeExpensePeriod,
} from '@/components/charts/chart-format'
import type { components } from '@/lib/api-types'
import { formatIsoDayMonth, formatIsoMonth } from '@/lib/dates'

/** API responses → the plain shapes the chart components take, with ready-made labels. */

type CategoryTotal = components['schemas']['CategoryTotal']
type TimeseriesPoint = components['schemas']['TimeseriesPoint']
type ApiBalancePoint = components['schemas']['BalancePoint']

export function toCategorySpending(categories: readonly CategoryTotal[]): CategorySpending[] {
  return categories.map((category) => ({
    categoryId: category.category_id,
    name: category.name,
    color: category.color,
    amountMinor: category.total_minor,
  }))
}

export function toIncomeExpensePeriods(
  points: readonly TimeseriesPoint[],
  locale?: string,
): IncomeExpensePeriod[] {
  return points.map((point) => ({
    period: point.period_start,
    label: formatIsoMonth(point.period_start, locale),
    incomeMinor: point.income_minor,
    expenseMinor: point.expense_minor,
  }))
}

/**
 * Without accounts (or before any money is recorded) every day's balance is 0; that is shown as the
 * chart's empty state rather than a flat line.
 */
export function toBalancePoints(
  points: readonly ApiBalancePoint[],
  locale?: string,
): BalancePoint[] {
  if (points.every((point) => point.balance_minor === 0)) return []
  return points.map((point) => ({
    date: point.day,
    label: formatIsoDayMonth(point.day, locale),
    balanceMinor: point.balance_minor,
  }))
}
