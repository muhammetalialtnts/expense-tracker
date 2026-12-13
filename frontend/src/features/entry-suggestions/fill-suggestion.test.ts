import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import type { TransactionFormValues } from '@/features/transactions/transaction-form'

import type { EntrySuggestion } from './api'
import { type FillState, planFill } from './fill-suggestion'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function account(n: number, currency: string, isArchived = false): Account {
  return {
    id: id(n),
    name: `Account ${String(n)}`,
    type: 'bank',
    currency,
    opening_balance_minor: 0,
    current_balance_minor: 0,
    is_archived: isArchived,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }
}

function category(n: number, kind: Category['kind']): Category {
  return {
    id: id(n),
    name: `Category ${String(n)}`,
    kind,
    color: '#f97316',
    icon: 'utensils',
    parent_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }
}

const euro = account(1, 'EUR')
const dollar = account(2, 'USD')
const archivedDollar = account(3, 'USD', true)
const food = category(10, 'expense')
const salary = category(11, 'income')
const accounts = [euro, dollar, archivedDollar]
const categories = [food, salary]

const nothing: EntrySuggestion = {
  type: null,
  amount_minor: null,
  currency: null,
  occurred_on: null,
  payee: null,
  note: null,
  category_id: null,
  account_id: null,
}

const blank: TransactionFormValues = {
  type: 'expense',
  account_id: euro.id,
  to_account_id: '',
  category_id: '',
  amount: '',
  occurred_on: '2026-03-10',
  payee: '',
  note: '',
  tag_ids: [],
}

function state(overrides: Partial<FillState> = {}, values: Partial<TransactionFormValues> = {}) {
  return { values: { ...blank, ...values }, dirty: {}, isEditing: false, ...overrides }
}

const receipt: EntrySuggestion = {
  type: 'expense',
  amount_minor: 4550,
  currency: 'EUR',
  occurred_on: '2026-03-02',
  payee: 'Migros',
  note: 'Bread',
  category_id: food.id,
  account_id: euro.id,
}

describe('planFill', () => {
  it('fills a blank new form completely', () => {
    const plan = planFill(receipt, state(), accounts, categories)

    expect(plan.values).toMatchObject({
      account_id: euro.id,
      category_id: food.id,
      amount: '45.50',
      occurred_on: '2026-03-02',
      payee: 'Migros',
      note: 'Bread',
    })
    expect(plan.currencyMismatch).toBeNull()
  })

  it('fills nothing from an empty suggestion', () => {
    const plan = planFill(nothing, state(), accounts, categories)

    expect(plan.values).toEqual({})
    expect(plan.filled).toEqual([])
  })

  it('keeps what the person typed', () => {
    const plan = planFill(
      receipt,
      state(
        { dirty: { payee: true, amount: true, occurred_on: true } },
        {
          payee: 'My shop',
          amount: '9',
          occurred_on: '2026-03-09',
        },
      ),
      accounts,
      categories,
    )

    expect(plan.values.payee).toBeUndefined()
    expect(plan.values.amount).toBeUndefined()
    expect(plan.values.occurred_on).toBeUndefined()
    expect(plan.values.note).toBe('Bread')
  })

  it('fills a field the person emptied again', () => {
    const plan = planFill(
      receipt,
      state({ dirty: { payee: true } }, { payee: '' }),
      accounts,
      categories,
    )

    expect(plan.values.payee).toBe('Migros')
  })

  it('never replaces what an edited transaction already has, only its empty fields', () => {
    const plan = planFill(
      receipt,
      state({ isEditing: true }, { account_id: euro.id, payee: 'Old', amount: '1.00', note: '' }),
      accounts,
      categories,
    )

    expect(plan.values.payee).toBeUndefined()
    expect(plan.values.amount).toBeUndefined()
    expect(plan.values.occurred_on).toBeUndefined()
    expect(plan.values.type).toBeUndefined()
    expect(plan.values.note).toBe('Bread')
    expect(plan.values.category_id).toBe(food.id)
  })

  it('does not fill the amount when the account has another currency, and says so', () => {
    const plan = planFill(
      { ...receipt, currency: 'USD', account_id: null },
      state(),
      accounts,
      categories,
    )

    expect(plan.values.amount).toBeUndefined()
    expect(plan.currencyMismatch).toEqual({ suggestionCurrency: 'USD', accountCurrency: 'EUR' })
  })

  it('takes the currency from the account the suggestion picked', () => {
    const plan = planFill(
      { ...receipt, currency: 'USD', account_id: dollar.id },
      state(),
      accounts,
      categories,
    )

    expect(plan.values).toMatchObject({ account_id: dollar.id, amount: '45.50' })
    expect(plan.currencyMismatch).toBeNull()
  })

  it('does not say anything about the currency when the person typed an amount', () => {
    const plan = planFill(
      { ...receipt, currency: 'USD' },
      state({ dirty: { amount: true } }, { amount: '5' }),
      accounts,
      categories,
    )

    expect(plan.currencyMismatch).toBeNull()
  })

  it('does not pick an archived account', () => {
    const plan = planFill(
      { ...receipt, account_id: archivedDollar.id },
      state(),
      accounts,
      categories,
    )

    expect(plan.values.account_id).toBeUndefined()
  })

  it('switches to income and clears the category when the suggestion is income', () => {
    const plan = planFill(
      { ...receipt, type: 'income', category_id: salary.id },
      state(),
      accounts,
      categories,
    )

    expect(plan.values).toMatchObject({ type: 'income', category_id: salary.id })
  })

  it('does not change the type once the person chose a category of their own', () => {
    const plan = planFill(
      { ...receipt, type: 'income', category_id: salary.id },
      state({ dirty: { category_id: true } }, { category_id: food.id }),
      accounts,
      categories,
    )

    expect(plan.values.type).toBeUndefined()
    expect(plan.values.category_id).toBeUndefined()
  })

  it('does not use a category of the other kind', () => {
    const plan = planFill({ ...receipt, category_id: salary.id }, state(), accounts, categories)

    expect(plan.values.category_id).toBeUndefined()
  })

  it('leaves a transfer alone', () => {
    const plan = planFill(
      { ...receipt, type: 'income' },
      state({}, { type: 'transfer' }),
      accounts,
      categories,
    )

    expect(plan.values.type).toBeUndefined()
  })

  it('formats amounts by the currency, such as yen without decimals', () => {
    const yen = account(4, 'JPY')
    const plan = planFill(
      { ...receipt, currency: 'JPY', amount_minor: 1200, account_id: yen.id },
      state(),
      [...accounts, yen],
      categories,
    )

    expect(plan.values.amount).toBe('1200')
  })
})
