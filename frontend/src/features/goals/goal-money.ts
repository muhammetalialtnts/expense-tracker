import { z } from 'zod'

import { localized } from '@/i18n/current'
import { positiveAmountMessage } from '@/lib/amount-messages'
import { isIsoDate } from '@/lib/dates'
import { parseAmountInput } from '@/lib/money'

import type { GoalEntryCreate } from './api'

/** Whether money goes into a goal or comes back out of it. */
export type MoneyDirection = 'add' | 'take_out'

/** Same limit as the backend's `GOAL_NOTE_MAX_LENGTH`. */
export const ENTRY_NOTE_MAX_LENGTH = 200

export const ENTRY_FIELDS = ['amount', 'entry_date', 'note'] as const

export function makeEntrySchema(currency: string) {
  return z
    .object({
      /** As typed, always positive: the direction decides the sign. */
      amount: z.string(),
      entry_date: z.string().refine(
        (value): boolean => isIsoDate(value),
        localized((m) => m.common.validation.chooseDate),
      ),
      note: z
        .string()
        .trim()
        .max(
          ENTRY_NOTE_MAX_LENGTH,
          localized((m) => m.common.validation.maxCharacters(ENTRY_NOTE_MAX_LENGTH)),
        ),
    })
    .superRefine((values, context) => {
      const amount = parseAmountInput(values.amount, currency)
      if (amount !== null && amount > 0) return
      context.addIssue({
        code: 'custom',
        path: ['amount'],
        message: positiveAmountMessage(currency, { whole: '200', decimal: '200.00' }),
      })
    })
}

export type EntryFormValues = z.infer<ReturnType<typeof makeEntrySchema>>

export function toEntryFormValues(today: string): EntryFormValues {
  return { amount: '', entry_date: today, note: '' }
}

export function toEntryCreate(
  values: EntryFormValues,
  currency: string,
  direction: MoneyDirection,
): GoalEntryCreate {
  const amount = parseAmountInput(values.amount, currency) ?? 0
  const note = values.note.trim()
  return {
    amount_minor: direction === 'add' ? amount : -amount,
    entry_date: values.entry_date,
    note: note === '' ? null : note,
  }
}
