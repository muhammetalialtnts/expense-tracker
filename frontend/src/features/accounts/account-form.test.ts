import {
  accountFormSchema,
  toAccountCreate,
  toAccountFormValues,
  toAccountUpdate,
} from './account-form'
import type { Account } from './api'

const wallet: Account = {
  id: '00000000-0000-4000-8000-0000000000a1',
  name: 'Wallet',
  type: 'cash',
  currency: 'USD',
  opening_balance_minor: -4250,
  current_balance_minor: 1000,
  is_archived: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const valid = { name: 'Bank', type: 'bank', currency: 'USD', opening_balance: '' } as const

function balanceError(values: Record<string, string>) {
  const result = accountFormSchema.safeParse({ ...valid, ...values })
  return result.success
    ? undefined
    : result.error.issues.find((issue) => issue.path[0] === 'opening_balance')?.message
}

describe('accountFormSchema', () => {
  it.each(['', '0', '1250.50', '-300', '12,5'])('accepts the balance %j', (opening_balance) => {
    expect(balanceError({ opening_balance })).toBeUndefined()
  })

  it('rejects more decimals than the currency has', () => {
    expect(balanceError({ opening_balance: '1.005' })).toMatch(/up to 2 decimals/)
    expect(balanceError({ opening_balance: '1.5', currency: 'JPY' })).toMatch(/whole amount/)
  })

  it('rejects blank names and unsupported currencies', () => {
    const result = accountFormSchema.safeParse({ ...valid, name: '  ', currency: 'XYZ' })

    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(['name', 'currency'])
  })
})

describe('form values', () => {
  it('starts a new account empty, in the default currency', () => {
    expect(toAccountFormValues(null, 'TRY')).toEqual({
      name: '',
      type: 'bank',
      currency: 'TRY',
      opening_balance: '',
    })
  })

  it('shows an existing opening balance as a decimal', () => {
    expect(toAccountFormValues(wallet, 'TRY').opening_balance).toBe('-42.50')
  })

  it('creates with the balance in minor units (empty is zero)', () => {
    expect(toAccountCreate({ ...valid, opening_balance: '12.3' })).toEqual({
      name: 'Bank',
      type: 'bank',
      currency: 'USD',
      opening_balance_minor: 1230,
    })
    expect(toAccountCreate(valid).opening_balance_minor).toBe(0)
  })

  it('updates only what changed, never the currency', () => {
    const unchanged = toAccountFormValues(wallet, 'USD')

    expect(toAccountUpdate(unchanged, wallet)).toEqual({})
    expect(
      toAccountUpdate(
        { ...unchanged, type: 'savings', opening_balance: '-42.5', currency: 'EUR' },
        wallet,
      ),
    ).toEqual({ type: 'savings' })
    expect(toAccountUpdate({ ...unchanged, name: 'Pocket', opening_balance: '0' }, wallet)).toEqual(
      { name: 'Pocket', opening_balance_minor: 0 },
    )
  })
})
