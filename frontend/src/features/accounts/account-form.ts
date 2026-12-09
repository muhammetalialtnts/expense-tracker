import { z } from 'zod'

import { isSupportedCurrency } from '@/lib/currencies'
import { currencyExponent, minorUnitsToDecimalString, parseAmountInput } from '@/lib/money'

import { ACCOUNT_TYPES } from './account-types'
import type { Account, AccountCreate, AccountUpdate } from './api'

/** Same limit as the backend's `ACCOUNT_NAME_MAX_LENGTH`. */
export const ACCOUNT_NAME_MAX_LENGTH = 100

export const ACCOUNT_FIELDS = ['name', 'type', 'currency', 'opening_balance'] as const

export const accountFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter a name.')
      .max(ACCOUNT_NAME_MAX_LENGTH, `Use at most ${String(ACCOUNT_NAME_MAX_LENGTH)} characters.`),
    type: z.enum(ACCOUNT_TYPES),
    currency: z
      .string()
      .refine((code): boolean => isSupportedCurrency(code), 'Choose a supported currency.'),
    /** As typed, e.g. "1250.50"; empty means zero. */
    opening_balance: z.string(),
  })
  .superRefine((values, context) => {
    if (!isSupportedCurrency(values.currency)) return
    if (parseAmountInput(values.opening_balance || '0', values.currency) !== null) return
    const decimals = currencyExponent(values.currency)
    context.addIssue({
      code: 'custom',
      path: ['opening_balance'],
      message:
        decimals === 0
          ? 'Enter a whole amount, like 1250 or -300.'
          : `Enter an amount with up to ${String(decimals)} decimals, like 1250.50 or -300.`,
    })
  })

export type AccountFormValues = z.infer<typeof accountFormSchema>

export function toAccountFormValues(
  account: Account | null,
  defaultCurrency: string,
): AccountFormValues {
  if (!account) {
    return { name: '', type: 'bank', currency: defaultCurrency, opening_balance: '' }
  }
  return {
    name: account.name,
    type: account.type,
    currency: account.currency,
    opening_balance: minorUnitsToDecimalString(account.opening_balance_minor, account.currency),
  }
}

/** Valid form values → minor units. The schema already rejected anything unparseable. */
function openingBalanceMinor(values: AccountFormValues): number {
  return parseAmountInput(values.opening_balance || '0', values.currency) ?? 0
}

export function toAccountCreate(values: AccountFormValues): AccountCreate {
  return {
    name: values.name,
    type: values.type,
    currency: values.currency,
    opening_balance_minor: openingBalanceMinor(values),
  }
}

/** Only what changed. The currency is fixed once an account exists, so it is never sent. */
export function toAccountUpdate(values: AccountFormValues, account: Account): AccountUpdate {
  const update: AccountUpdate = {}
  if (values.name !== account.name) update.name = values.name
  if (values.type !== account.type) update.type = values.type
  const balance = openingBalanceMinor({ ...values, currency: account.currency })
  if (balance !== account.opening_balance_minor) update.opening_balance_minor = balance
  return update
}
