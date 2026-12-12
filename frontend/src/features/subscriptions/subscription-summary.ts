import type { CategorySpending } from '@/components/charts/chart-format'
import type { Category } from '@/features/categories/api'
import type { RecurringPayment } from '@/features/recurring/api'

import type { CurrencyCost, SubscriptionSummary } from './api'

/** A category can be missing for a moment, while the list of categories is being refreshed. */
const UNKNOWN_CATEGORY_COLOR = '#64748b'

/** The user's own currency first; the others stay in the API's order. */
export function sortTotals(
  totals: readonly CurrencyCost[],
  defaultCurrency: string,
): CurrencyCost[] {
  return [
    ...totals.filter((total) => total.currency === defaultCurrency),
    ...totals.filter((total) => total.currency !== defaultCurrency),
  ]
}

export function toCategoryCosts(
  total: CurrencyCost,
  categories: readonly Category[],
  unknownName: string,
): CategorySpending[] {
  const byId = new Map(categories.map((category) => [category.id, category]))
  return total.categories.map(({ category_id, monthly_minor }) => {
    const category = byId.get(category_id)
    return {
      categoryId: category_id,
      name: category?.name ?? unknownName,
      color: category?.color ?? UNKNOWN_CATEGORY_COLOR,
      amountMinor: monthly_minor,
    }
  })
}

export interface CurrentSubscription {
  payment: RecurringPayment
  monthlyMinor: number
}

/** The payments behind the summary, in its order: active first, most expensive first. */
export function toCurrentSubscriptions(
  summary: SubscriptionSummary,
  payments: readonly RecurringPayment[],
): CurrentSubscription[] {
  const byId = new Map(payments.map((payment) => [payment.id, payment]))
  return summary.subscriptions.flatMap(({ recurring_payment_id, monthly_minor }) => {
    const payment = byId.get(recurring_payment_id)
    return payment ? [{ payment, monthlyMinor: monthly_minor }] : []
  })
}

/** A plain monthly payment already shows its monthly cost. */
export function isPlainMonthly({ frequency, interval }: RecurringPayment): boolean {
  return frequency === 'monthly' && interval === 1
}
