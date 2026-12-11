import type { Budget } from './api'

/** At or above this share of the budget the bar turns to a warning. */
export const WARNING_PERCENT = 80
const FULL_PERCENT = 100

export type BudgetStatus = 'normal' | 'warning' | 'danger'

type BudgetProgress = Pick<Budget, 'percent_used' | 'remaining_minor'>

/**
 * normal below 80 %, warning from 80 % up to the full budget, danger once it is overspent.
 * `percent_used` is rounded down by the API (100.4 % arrives as 100), so overspending is read from
 * `remaining_minor < 0`, as the API docs advise.
 */
export function getBudgetStatus({ percent_used, remaining_minor }: BudgetProgress): BudgetStatus {
  if (remaining_minor < 0) return 'danger'
  if (percent_used >= WARNING_PERCENT) return 'warning'
  return 'normal'
}

/** The bar's fill, 0–100: an overspent budget shows a full bar (the text says by how much). */
export function getProgressValue(percentUsed: number): number {
  return Math.min(Math.max(percentUsed, 0), FULL_PERCENT)
}

/** What the month's spending is measured against: the amount plus any carried-over money. */
export function getBudgetTotal(budget: Pick<Budget, 'amount_minor' | 'carried_over_minor'>) {
  return budget.amount_minor + budget.carried_over_minor
}

export interface CurrencySummary {
  currency: string
  budgetedMinor: number
  spentMinor: number
  remainingMinor: number
}

/** Totals per currency (there is no FX), in the order each currency first appears. */
export function summarizeBudgets(budgets: readonly Budget[]): CurrencySummary[] {
  const byCurrency = new Map<string, CurrencySummary>()
  for (const budget of budgets) {
    const summary = byCurrency.get(budget.currency) ?? {
      currency: budget.currency,
      budgetedMinor: 0,
      spentMinor: 0,
      remainingMinor: 0,
    }
    summary.budgetedMinor += getBudgetTotal(budget)
    summary.spentMinor += budget.spent_minor
    summary.remainingMinor += budget.remaining_minor
    byCurrency.set(budget.currency, summary)
  }
  return [...byCurrency.values()]
}
