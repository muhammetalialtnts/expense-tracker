import { z } from 'zod'

import { localized } from '@/i18n/current'
import { isIsoDate } from '@/lib/dates'
import { minorUnitsToDecimalString, parseAmountInput } from '@/lib/money'

import type { SettlementCreate } from './ledger-api'

export const SETTLE_FIELDS = ['amount', 'occurred_on'] as const

/** What a payment between two members is about. */
export interface Payment {
  fromId: string
  toId: string
  currency: string
  amountMinor: number
}

export function makeSettleSchema(currency: string) {
  return z
    .object({
      /** As typed. */
      amount: z.string(),
      occurred_on: z.string().refine(
        (value): boolean => isIsoDate(value),
        localized((m) => m.common.validation.chooseDate),
      ),
    })
    .superRefine((values, context) => {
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
export function toSettleFormValues(payment: Payment, today: string): SettleFormValues {
  return {
    amount: minorUnitsToDecimalString(payment.amountMinor, payment.currency),
    occurred_on: today,
  }
}

export function toSettlementCreate(values: SettleFormValues, payment: Payment): SettlementCreate {
  return {
    from_member_id: payment.fromId,
    to_member_id: payment.toId,
    amount_minor: parseAmountInput(values.amount, payment.currency) ?? 0,
    currency: payment.currency,
    occurred_on: values.occurred_on,
  }
}
