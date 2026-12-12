import type { Category } from '@/features/categories/api'

import type { Budget } from './api'
import {
  budgetFormSchema,
  getBudgetCategoryOptions,
  toBudgetCreate,
  toBudgetFormValues,
  toBudgetUpdate,
} from './budget-form'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function makeCategory(n: number, name: string, overrides: Partial<Category> = {}): Category {
  return {
    id: id(n),
    name,
    kind: 'expense',
    color: '#f97316',
    icon: 'utensils',
    parent_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const budget: Budget = {
  id: id(100),
  category_id: id(1),
  month: '2026-12',
  amount_minor: 25_000,
  currency: 'EUR',
  rollover: false,
  repeats: false,
  carried_over_minor: 0,
  spent_minor: 0,
  remaining_minor: 25_000,
  percent_used: 0,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

describe('budgetFormSchema', () => {
  const valid = {
    category_id: id(1),
    amount: '250.50',
    currency: 'EUR',
    rollover: false,
    repeats: false,
  }

  it('accepts a positive amount in the currency’s decimals', () => {
    expect(budgetFormSchema.safeParse(valid).success).toBe(true)
  })

  it.each([
    ['0', 'EUR'],
    ['-5', 'EUR'],
    ['1.234', 'EUR'],
    ['12.5', 'JPY'],
    ['', 'EUR'],
  ])('rejects %s %s', (amount, currency) => {
    const result = budgetFormSchema.safeParse({ ...valid, amount, currency })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(['amount'])
  })

  it('needs a category and a supported currency', () => {
    const result = budgetFormSchema.safeParse({ ...valid, category_id: '', currency: 'XXX' })
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(['category_id', 'currency'])
  })
})

describe('toBudgetCreate', () => {
  it('sends minor units, the month and the chosen currency', () => {
    const values = {
      category_id: id(1),
      amount: '1250',
      currency: 'JPY',
      rollover: true,
      repeats: true,
    }
    expect(toBudgetCreate(values, '2026-12')).toEqual({
      category_id: id(1),
      month: '2026-12',
      amount_minor: 1250,
      currency: 'JPY',
      rollover: true,
      repeats: true,
    })
  })
})

describe('toBudgetUpdate', () => {
  it('sends nothing when nothing changed', () => {
    expect(toBudgetUpdate(toBudgetFormValues(budget, 'USD'), budget)).toEqual({})
  })

  it('sends only the amount and rollover', () => {
    const values = { ...toBudgetFormValues(budget, 'USD'), amount: '300', rollover: true }
    expect(toBudgetUpdate(values, budget)).toEqual({ amount_minor: 30_000, rollover: true })
  })
})

describe('toBudgetFormValues', () => {
  it('starts a new budget in the default currency', () => {
    expect(toBudgetFormValues(null, 'TRY')).toEqual({
      category_id: '',
      amount: '',
      currency: 'TRY',
      rollover: false,
      repeats: false,
    })
  })

  it('shows an existing amount as a decimal', () => {
    expect(toBudgetFormValues(budget, 'USD').amount).toBe('250.00')
  })
})

describe('getBudgetCategoryOptions', () => {
  const food = makeCategory(1, 'Food')
  const groceries = makeCategory(2, 'Groceries', { parent_id: food.id })
  const rent = makeCategory(3, 'Rent')
  const salary = makeCategory(4, 'Salary', { kind: 'income' })
  const categories = [food, groceries, rent, salary]

  it('lists expense categories with subcategories under their parent', () => {
    const options = getBudgetCategoryOptions(categories, new Set())
    expect(options.map(({ label, isSubcategory }) => [label, isSubcategory])).toEqual([
      ['Food', false],
      ['Food › Groceries', true],
      ['Rent', false],
    ])
  })

  it('leaves out categories that already have a budget', () => {
    const options = getBudgetCategoryOptions(categories, new Set([food.id]))
    expect(options.map(({ label }) => label)).toEqual(['Food › Groceries', 'Rent'])
  })
})
