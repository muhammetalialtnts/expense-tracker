import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'

import type { Transaction } from './api'
import {
  getAccountOptions,
  getCategoryOptions,
  getTransferTargetOptions,
  makeTransactionSchema,
  toTransactionCreate,
  toTransactionFormValues,
  toTransactionUpdate,
} from './transaction-form'

function account(id: string, overrides: Partial<Account> = {}): Account {
  return {
    id,
    name: id,
    type: 'bank',
    currency: 'EUR',
    opening_balance_minor: 0,
    current_balance_minor: 0,
    is_archived: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const bank = account('bank', { name: 'Bank' })
const cash = account('cash', { name: 'Cash' })
const yen = account('yen', { name: 'Yen wallet', currency: 'JPY' })
const old = account('old', { name: 'Old', is_archived: true })
const accounts = [bank, cash, yen, old]

const expense: Transaction = {
  id: 'tx',
  type: 'expense',
  account_id: 'bank',
  to_account_id: null,
  category_id: 'food',
  amount_minor: 1250,
  currency: 'EUR',
  occurred_on: '2026-03-01',
  payee: 'Bakery',
  note: null,
  recurring_payment_id: null,
  occurrence_date: null,
  tags: [],
  receipt_count: 0,
  created_at: '2026-03-01T10:00:00Z',
  updated_at: '2026-03-01T10:00:00Z',
}

const defaults = { type: 'expense', accountId: 'bank', today: '2026-03-15' } as const

function issues(values: Record<string, string>) {
  const result = makeTransactionSchema(accounts).safeParse({
    ...toTransactionFormValues(null, defaults),
    category_id: 'food',
    amount: '10',
    ...values,
  })
  return result.success ? [] : result.error.issues.map((issue) => issue.path[0])
}

describe('makeTransactionSchema', () => {
  it('accepts a complete expense', () => {
    expect(issues({})).toEqual([])
  })

  it('checks the amount against the account’s currency', () => {
    expect(issues({ amount: '12.50' })).toEqual([])
    expect(issues({ amount: '12.5', account_id: 'yen' })).toEqual(['amount'])
    expect(issues({ amount: '0' })).toEqual(['amount'])
    expect(issues({ amount: '-5' })).toEqual(['amount'])
  })

  it('needs a category for expenses and a different destination for transfers', () => {
    expect(issues({ category_id: '' })).toEqual(['category_id'])
    expect(issues({ type: 'transfer', category_id: '' })).toEqual(['to_account_id'])
    expect(issues({ type: 'transfer', to_account_id: 'bank' })).toEqual(['to_account_id'])
    expect(issues({ type: 'transfer', to_account_id: 'cash' })).toEqual([])
  })
})

describe('payloads', () => {
  it('creates an expense with the amount in minor units and blank text as null', () => {
    const values = {
      ...toTransactionFormValues(null, defaults),
      category_id: 'food',
      amount: '12.5',
    }

    expect(toTransactionCreate(values, accounts)).toEqual({
      type: 'expense',
      account_id: 'bank',
      category_id: 'food',
      amount_minor: 1250,
      occurred_on: '2026-03-15',
      payee: null,
      note: null,
      tag_ids: [],
    })
  })

  it('creates a transfer without a category', () => {
    const values = {
      ...toTransactionFormValues(null, { ...defaults, type: 'transfer' }),
      to_account_id: 'cash',
      amount: '100',
    }

    expect(toTransactionCreate(values, accounts)).toMatchObject({
      type: 'transfer',
      to_account_id: 'cash',
      amount_minor: 10000,
    })
    expect(toTransactionCreate(values, accounts)).not.toHaveProperty('category_id')
  })

  it('updates only what changed, clearing text with null', () => {
    const values = toTransactionFormValues(expense, defaults)

    expect(values.amount).toBe('12.50')
    expect(toTransactionUpdate(values, expense, accounts)).toEqual({})
    expect(
      toTransactionUpdate(
        { ...values, amount: '13', payee: '', note: 'Croissants' },
        expense,
        accounts,
      ),
    ).toEqual({ amount_minor: 1300, payee: null, note: 'Croissants' })
  })

  it('sends the tag ids on create', () => {
    const values = {
      ...toTransactionFormValues(null, defaults),
      category_id: 'food',
      amount: '1',
      tag_ids: ['work', 'trip'],
    }

    expect(toTransactionCreate(values, accounts).tag_ids).toEqual(['work', 'trip'])
  })

  it('sends tag ids on update only when the set of tags changed', () => {
    const tagged: Transaction = {
      ...expense,
      tags: [
        { id: 'work', name: 'work' },
        { id: 'trip', name: 'trip' },
      ],
    }
    const values = toTransactionFormValues(tagged, defaults)

    expect(values.tag_ids).toEqual(['work', 'trip'])
    expect(toTransactionUpdate({ ...values, tag_ids: ['trip', 'work'] }, tagged, accounts)).toEqual(
      {},
    )
    expect(toTransactionUpdate({ ...values, tag_ids: ['work'] }, tagged, accounts)).toEqual({
      tag_ids: ['work'],
    })
    expect(toTransactionUpdate({ ...values, tag_ids: [] }, tagged, accounts)).toEqual({
      tag_ids: [],
    })
  })
})

describe('options', () => {
  it('offers active accounts plus the one being edited', () => {
    expect(getAccountOptions(accounts).map((option) => option.value)).toEqual([
      'bank',
      'cash',
      'yen',
    ])
    expect(getAccountOptions(accounts, 'old').map((option) => option.value)).toContain('old')
  })

  it('offers same-currency transfer targets only', () => {
    expect(getTransferTargetOptions(accounts, 'bank').map((option) => option.value)).toEqual([
      'cash',
    ])
    expect(getTransferTargetOptions(accounts, 'yen')).toEqual([])
  })

  it('lists categories of the kind, subcategories under their parent', () => {
    const base = { color: '#000000', icon: 'tag', created_at: '', updated_at: '' }
    const categories: Category[] = [
      { ...base, id: 'food', name: 'Food', kind: 'expense', parent_id: null },
      { ...base, id: 'groceries', name: 'Groceries', kind: 'expense', parent_id: 'food' },
      { ...base, id: 'bills', name: 'Bills', kind: 'expense', parent_id: null },
      { ...base, id: 'salary', name: 'Salary', kind: 'income', parent_id: null },
    ]

    expect(getCategoryOptions(categories, 'expense').map((option) => option.label)).toEqual([
      'Bills',
      'Food',
      'Food › Groceries',
    ])
  })
})
