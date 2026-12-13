import { z } from 'zod'

import { localized } from '@/i18n/current'
import { isIsoDate } from '@/lib/dates'
import { minorUnitsToDecimalString, parseAmountInput } from '@/lib/money'

import type { SettlementAccount, SettlementCreate } from './ledger-api'

/** What a payment between two members is about. */
export interface Payment {
  fromId: string
  toId: string
  currency: string
  amountMinor: number
}

/** `isPaying`: the signed-in person is who paid, so it is an expense and needs a category. */
export function makeSettleSchema(currency: string, isPaying: boolean) {
  return z
    .object({
      account_id: z.string().min(
        1,
        localized((m) => m.common.validation.chooseAccount),
      ),
      category_id: z.string(),
      /** As typed. */
      amount: z.string(),
      occurred_on: z.string().refine(
        (value): boolean => isIsoDate(value),
        localized((m) => m.common.validation.chooseDate),
      ),
    })
    .superRefine((values, context) => {
      if (isPaying && !values.category_id) {
        context.addIssue({
          code: 'custom',
          path: ['category_id'],
          message: localized((m) => m.common.validation.chooseCategory).error(),
        })
      }
      const amount = parseAmountInput(values.amount, currency)
      if (amount !== null && amount > 0) return
      context.addIssue({
        code: 'custom',
        path: ['amount'],
        message: localized((m) => m.households.settle.amountError).error(),
      })
    })
}

export type SettleFormValues = z.infer<ReturnType<typeof makeSettleSchema>>

/** The suggested payment, in full and dated today: the person only changes what differs. */
export function toSettleFormValues(
  payment: Payment,
  today: string,
  accountId: string,
): SettleFormValues {
  return {
    account_id: accountId,
    category_id: '',
    amount: minorUnitsToDecimalString(payment.amountMinor, payment.currency),
    occurred_on: today,
  }
}

export function toSettlementAccount(values: SettleFormValues): SettlementAccount {
  return { account_id: values.account_id, category_id: values.category_id || null }
}

export function toSettlementCreate(values: SettleFormValues, payment: Payment): SettlementCreate {
  return {
    ...toSettlementAccount(values),
    from_member_id: payment.fromId,
    to_member_id: payment.toId,
    amount_minor: parseAmountInput(values.amount, payment.currency) ?? 0,
    currency: payment.currency,
    occurred_on: values.occurred_on,
  }
}
