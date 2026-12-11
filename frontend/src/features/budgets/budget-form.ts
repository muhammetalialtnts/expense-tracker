import { z } from 'zod'

import type { Category } from '@/features/categories/api'
import { groupCategories } from '@/features/categories/category-form'
import { isSupportedCurrency } from '@/lib/currencies'
import { currencyExponent, minorUnitsToDecimalString, parseAmountInput } from '@/lib/money'

import type { Budget, BudgetCreate, BudgetUpdate } from './api'

export const BUDGET_FIELDS = ['category_id', 'amount', 'currency', 'rollover'] as const

export const budgetFormSchema = z
  .object({
    /** Fixed once the budget exists. */
    category_id: z.string().min(1, 'Choose a category.'),
    /** As typed, e.g. "250.00". */
    amount: z.string(),
    /** Fixed once the budget exists. */
    currency: z
      .string()
      .refine((code): boolean => isSupportedCurrency(code), 'Choose a supported currency.'),
    rollover: z.boolean(),
  })
  .superRefine((values, context) => {
    if (!isSupportedCurrency(values.currency)) return
    const amount = parseAmountInput(values.amount, values.currency)
    if (amount !== null && amount > 0) return
    const decimals = currencyExponent(values.currency)
    context.addIssue({
      code: 'custom',
      path: ['amount'],
      message:
        decimals === 0
          ? 'Enter an amount above zero, like 500.'
          : `Enter an amount above zero with up to ${String(decimals)} decimals, like 250.00.`,
    })
  })

export type BudgetFormValues = z.infer<typeof budgetFormSchema>

export function toBudgetFormValues(
  budget: Budget | null,
  defaultCurrency: string,
): BudgetFormValues {
  if (!budget) {
    return { category_id: '', amount: '', currency: defaultCurrency, rollover: false }
  }
  return {
    category_id: budget.category_id,
    amount: minorUnitsToDecimalString(budget.amount_minor, budget.currency),
    currency: budget.currency,
    rollover: budget.rollover,
  }
}

function amountMinor(values: BudgetFormValues): number {
  // The schema already checked the amount against the currency.
  return parseAmountInput(values.amount, values.currency) ?? 0
}

export function toBudgetCreate(values: BudgetFormValues, month: string): BudgetCreate {
  return {
    category_id: values.category_id,
    month,
    amount_minor: amountMinor(values),
    currency: values.currency,
    rollover: values.rollover,
  }
}

/** Only what changed. Category, month and currency are fixed, so they are never sent. */
export function toBudgetUpdate(values: BudgetFormValues, budget: Budget): BudgetUpdate {
  const update: BudgetUpdate = {}
  const amount = parseAmountInput(values.amount, budget.currency) ?? 0
  if (amount !== budget.amount_minor) update.amount_minor = amount
  if (values.rollover !== budget.rollover) update.rollover = values.rollover
  return update
}

export interface CategoryOption {
  category: Category
  isSubcategory: boolean
  /** "Food › Groceries" for subcategories, so the choice is clear out of context. */
  label: string
}

/**
 * Expense categories that can get a budget this month, each parent followed by its subcategories
 * (as on the categories page). Categories that already have one (`budgetedIds`) are left out, as
 * the API allows one budget per category and month.
 */
export function getBudgetCategoryOptions(
  categories: readonly Category[],
  budgetedIds: ReadonlySet<string>,
): CategoryOption[] {
  return groupCategories(categories, 'expense')
    .flatMap(({ category, children }) => [
      { category, isSubcategory: false, label: category.name },
      ...children.map((child) => ({
        category: child,
        isSubcategory: true,
        label: `${category.name} › ${child.name}`,
      })),
    ])
    .filter((option) => !budgetedIds.has(option.category.id))
}
