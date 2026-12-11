import { z } from 'zod'

import { isSupportedCurrency } from '@/lib/currencies'
import { minorUnitsToDecimalString, parseAmountInput } from '@/lib/money'

import { ACCOUNT_TYPES } from './account-types'
import type { Account, AccountCreate, AccountUpdate } from './api'
import { localized } from '@/i18n/current'
import { amountFormatMessage } from '@/lib/amount-messages'

/** Same limit as the backend's `ACCOUNT_NAME_MAX_LENGTH`. */
export const ACCOUNT_NAME_MAX_LENGTH = 100

export const ACCOUNT_FIELDS = ['name', 'type', 'currency', 'opening_balance'] as const

export const accountFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(
        1,
        localized((m) => m.common.validation.enterName),
      )
      .max(
        ACCOUNT_NAME_MAX_LENGTH,
        localized((m) => m.common.validation.maxCharacters(ACCOUNT_NAME_MAX_LENGTH)),
      ),
    type: z.enum(ACCOUNT_TYPES),
    currency: z.string().refine(
      (code): boolean => isSupportedCurrency(code),
      localized((m) => m.common.validation.supportedCurrency),
    ),
    /** As typed, e.g. "1250.50"; empty means zero. */
    opening_balance: z.string(),
  })
  .superRefine((values, context) => {
    if (!isSupportedCurrency(values.currency)) return
    if (parseAmountInput(values.opening_balance || '0', values.currency) !== null) return
    context.addIssue({
      code: 'custom',
      path: ['opening_balance'],
      message: amountFormatMessage(values.currency),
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
