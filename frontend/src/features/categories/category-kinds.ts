import type { CategoryKind } from './api'

/** Display order on the page, matching the API's (expense first). */
export const CATEGORY_KINDS = ['expense', 'income'] as const satisfies readonly CategoryKind[]

export const KIND_LABELS: Record<CategoryKind, { title: string; singular: string }> = {
  expense: { title: 'Expense', singular: 'expense' },
  income: { title: 'Income', singular: 'income' },
}
