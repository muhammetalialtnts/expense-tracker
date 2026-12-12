import type { Account } from '@/features/accounts/api'

import type { RecurringPayment } from './api'
import {
  makePaySchema,
  makeRecurringSchema,
  parseInterval,
  type RecurringFormValues,
  toRecurringCreate,
  toRecurringFormValues,
  toRecurringPay,
  toRecurringUpdate,
} from './recurring-form'

const account: Account = {
  id: 'acc-eur',
  name: 'Bank',
  type: 'bank',
  currency: 'EUR',
  opening_balance_minor: 0,
  current_balance_minor: 0,
  is_archived: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}
const yenAccount: Account = { ...account, id: 'acc-jpy', currency: 'JPY' }
const accounts = [account, yenAccount]

const rent: RecurringPayment = {
  id: 'rent',
  name: 'Rent',
  type: 'expense',
  account_id: account.id,
  category_id: 'housing',
  amount_minor: 95_000,
  currency: 'EUR',
  payee: 'Landlord',
  frequency: 'monthly',
  interval: 1,
  start_date: '2026-01-01',
  end_date: null,
  next_due_date: '2027-01-01',
  last_payment: null,
  is_subscription: false,
  catalogue_service_id: null,
  catalogue_plan_id: null,
  auto_post: false,
  status: 'active',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

function values(overrides: Partial<RecurringFormValues> = {}): RecurringFormValues {
  return {
    ...toRecurringFormValues(null, { accountId: account.id, today: '2026-12-11' }),
    name: 'Gym',
    category_id: 'sport',
    amount: '29.90',
    ...overrides,
  }
}

function errorPaths(input: RecurringFormValues): string[] {
  const result = makeRecurringSchema(accounts).safeParse(input)
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'))
}

describe('parseInterval', () => {
  it.each([
    ['1', 1],
    [' 12 ', 12],
    ['366', 366],
    ['0', null],
    ['367', null],
    ['1.5', null],
    ['-2', null],
    ['', null],
  ])('%j → %j', (text, expected) => {
    expect(parseInterval(text)).toBe(expected)
  })
})

describe('recurring form schema', () => {
  it('accepts a complete payment', () => {
    expect(errorPaths(values())).toEqual([])
  })

  it('checks the amount against the account’s currency', () => {
    expect(errorPaths(values({ amount: '0' }))).toEqual(['amount'])
    expect(errorPaths(values({ account_id: yenAccount.id, amount: '12.50' }))).toEqual(['amount'])
    expect(errorPaths(values({ account_id: yenAccount.id, amount: '1250' }))).toEqual([])
  })

  it('requires a name, category and valid interval', () => {
    expect(errorPaths(values({ name: '  ', category_id: '', interval: '0' }))).toEqual([
      'name',
      'category_id',
      'interval',
    ])
  })

  it.each([
    ['daily', '365', '366'],
    ['weekly', '52', '53'],
    ['monthly', '12', '13'],
    ['yearly', '10', '11'],
  ] as const)('limits a %s interval to %s', (frequency, highest, tooHigh) => {
    expect(errorPaths(values({ frequency, interval: highest }))).toEqual([])
    expect(errorPaths(values({ frequency, interval: tooHigh }))).toEqual(['interval'])
  })

  it('lets a payment keep the longer interval it already has', () => {
    const existing = { ...rent, frequency: 'monthly', interval: 18 } as const
    const schema = makeRecurringSchema(accounts, existing)
    const accepts = (overrides: Partial<RecurringFormValues>) =>
      schema.safeParse(values(overrides)).success

    expect(accepts({ frequency: 'monthly', interval: '18' })).toBe(true)
    expect(accepts({ frequency: 'monthly', interval: '19' })).toBe(false)
    expect(accepts({ frequency: 'yearly', interval: '18' })).toBe(false)
  })

  it('only checks the end date when the payment ends', () => {
    expect(errorPaths(values({ has_end_date: false, end_date: '' }))).toEqual([])
    expect(errorPaths(values({ has_end_date: true, end_date: '' }))).toEqual(['end_date'])
    expect(
      errorPaths(values({ has_end_date: true, start_date: '2027-01-10', end_date: '2027-01-09' })),
    ).toEqual(['end_date'])
    expect(
      errorPaths(values({ has_end_date: true, start_date: '2027-01-10', end_date: '2027-01-10' })),
    ).toEqual([])
  })
})

describe('toRecurringCreate', () => {
  it('sends minor units, a numeric interval and no end date when it doesn’t end', () => {
    expect(
      toRecurringCreate(
        values({ interval: '2', frequency: 'weekly', end_date: '2027-05-01' }),
        accounts,
      ),
    ).toEqual({
      name: 'Gym',
      type: 'expense',
      account_id: account.id,
      category_id: 'sport',
      amount_minor: 2990,
      payee: null,
      frequency: 'weekly',
      interval: 2,
      start_date: '2026-12-11',
      end_date: null,
      auto_post: false,
    })
  })
})

describe('toRecurringUpdate', () => {
  it('sends nothing when nothing changed', () => {
    expect(
      toRecurringUpdate(toRecurringFormValues(rent, { accountId: '', today: '' }), rent, accounts),
    ).toEqual({})
  })

  it('sends only the changed fields, clearing the payee with null', () => {
    const edited = {
      ...toRecurringFormValues(rent, { accountId: '', today: '' }),
      amount: '1000',
      payee: '',
      has_end_date: true,
      end_date: '2027-12-01',
      auto_post: true,
    }
    expect(toRecurringUpdate(edited, rent, accounts)).toEqual({
      amount_minor: 100_000,
      payee: null,
      end_date: '2027-12-01',
      auto_post: true,
    })
  })

  it('clears the end date when it is switched off', () => {
    const ending = { ...rent, end_date: '2027-06-01' }
    const edited = {
      ...toRecurringFormValues(ending, { accountId: '', today: '' }),
      has_end_date: false,
    }
    expect(toRecurringUpdate(edited, ending, accounts)).toEqual({ end_date: null })
  })
})

describe('pay form', () => {
  it('validates the amount in the payment’s currency and the date', () => {
    const schema = makePaySchema('EUR')
    expect(schema.safeParse({ amount: '950', occurred_on: '2027-01-01' }).success).toBe(true)
    expect(schema.safeParse({ amount: '9.999', occurred_on: '2027-01-01' }).success).toBe(false)
    expect(schema.safeParse({ amount: '950', occurred_on: '' }).success).toBe(false)
  })

  it('sends the amount in minor units and the date', () => {
    expect(toRecurringPay({ amount: '950,50', occurred_on: '2027-01-02' }, 'EUR')).toEqual({
      amount_minor: 95_050,
      occurred_on: '2027-01-02',
    })
  })
})
