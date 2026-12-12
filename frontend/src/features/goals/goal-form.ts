import { z } from 'zod'

import { currentMessages, localized } from '@/i18n/current'
import { positiveAmountMessage } from '@/lib/amount-messages'
import { isSupportedCurrency } from '@/lib/currencies'
import { isIsoDate } from '@/lib/dates'
import { minorUnitsToDecimalString, parseAmountInput } from '@/lib/money'

import type { Goal, GoalCreate, GoalUpdate } from './api'

/** Same limit as the backend's `GOAL_NAME_MAX_LENGTH`. */
export const GOAL_NAME_MAX_LENGTH = 100

export const GOAL_FIELDS = ['name', 'amount', 'currency', 'target_date'] as const

export const goalFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(
        1,
        localized((m) => m.common.validation.enterName),
      )
      .max(
        GOAL_NAME_MAX_LENGTH,
        localized((m) => m.common.validation.maxCharacters(GOAL_NAME_MAX_LENGTH)),
      ),
    /** As typed, e.g. "1500.00". */
    amount: z.string(),
    /** Fixed once the goal exists. */
    currency: z.string().refine(
      (code): boolean => isSupportedCurrency(code),
      localized((m) => m.common.validation.supportedCurrency),
    ),
    /** `"YYYY-MM-DD"`, or empty for no date. */
    target_date: z.string(),
  })
  .superRefine((values, context) => {
    if (values.target_date !== '' && !isIsoDate(values.target_date)) {
      context.addIssue({
        code: 'custom',
        path: ['target_date'],
        message: currentMessages().common.validation.chooseDate,
      })
    }
    if (!isSupportedCurrency(values.currency)) return
    const amount = parseAmountInput(values.amount, values.currency)
    if (amount !== null && amount > 0) return
    context.addIssue({
      code: 'custom',
      path: ['amount'],
      message: positiveAmountMessage(values.currency, { whole: '5000', decimal: '1500.00' }),
    })
  })

export type GoalFormValues = z.infer<typeof goalFormSchema>

export function toGoalFormValues(goal: Goal | null, defaultCurrency: string): GoalFormValues {
  if (!goal) return { name: '', amount: '', currency: defaultCurrency, target_date: '' }
  return {
    name: goal.name,
    amount: minorUnitsToDecimalString(goal.target_amount_minor, goal.currency),
    currency: goal.currency,
    target_date: goal.target_date ?? '',
  }
}

function amountMinor(values: GoalFormValues): number {
  // The schema already checked the amount against the currency.
  return parseAmountInput(values.amount, values.currency) ?? 0
}

export function toGoalCreate(values: GoalFormValues): GoalCreate {
  return {
    name: values.name.trim(),
    target_amount_minor: amountMinor(values),
    currency: values.currency,
    target_date: values.target_date === '' ? null : values.target_date,
  }
}

/** Only what changed. The currency is never sent: it is fixed once a goal exists. */
export function toGoalUpdate(values: GoalFormValues, goal: Goal): GoalUpdate {
  const update: GoalUpdate = {}
  const name = values.name.trim()
  if (name !== goal.name) update.name = name
  const amount = parseAmountInput(values.amount, goal.currency) ?? 0
  if (amount !== goal.target_amount_minor) update.target_amount_minor = amount
  const date = values.target_date === '' ? null : values.target_date
  if (date !== goal.target_date) update.target_date = date
  return update
}
