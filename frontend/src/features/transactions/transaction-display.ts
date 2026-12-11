import type { Category } from '@/features/categories/api'
import { formatMoney } from '@/lib/money'

import type { Transaction, TransactionType } from './api'

export const TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
}

/** Category names for lists and selects; subcategories read "Food › Groceries". */
export function getCategoryLabels(categories: readonly Category[]): Map<string, string> {
  const names = new Map(categories.map((category) => [category.id, category.name]))
  return new Map(
    categories.map((category) => {
      const parentName = category.parent_id ? names.get(category.parent_id) : undefined
      return [category.id, parentName ? `${parentName} › ${category.name}` : category.name]
    }),
  )
}

/** Expenses read "−€12.50", income "+€12.50"; a transfer only moves money, so it has no sign. */
export function formatSignedAmount(
  amountMinor: number,
  currency: string,
  type: TransactionType,
): string {
  if (type === 'transfer') return formatMoney(amountMinor, currency)
  return formatMoney(type === 'expense' ? -amountMinor : amountMinor, currency, {
    signDisplay: 'always',
  })
}

export function formatTransactionAmount(transaction: Transaction): string {
  return formatSignedAmount(transaction.amount_minor, transaction.currency, transaction.type)
}
