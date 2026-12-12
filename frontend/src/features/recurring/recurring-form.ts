import { z } from 'zod'

import type { Account } from '@/features/accounts/api'
import { PAYEE_MAX_LENGTH } from '@/features/transactions/transaction-form'
import { isIsoDate } from '@/lib/dates'
import { minorUnitsToDecimalString, parseAmountInput } from '@/lib/money'

import type {
  Frequency,
  RecurringPayment,
  RecurringPaymentCreate,
  RecurringPaymentPay,
  RecurringPaymentUpdate,
} from './api'
import { FREQUENCIES, RECURRING_TYPES } from './recurring-display'
import { currentMessages, localized } from '@/i18n/current'
import { positiveAmountMessage } from '@/lib/amount-messages'

/** Same limits as the backend (`app/models/recurring_payment.py`, `app/domain/schedule.py`). */
export const NAME_MAX_LENGTH = 100
export const MIN_INTERVAL = 1
export const MAX_INTERVAL = 366
/** What the form accepts per frequency; tighter than the API, where "every 366 months" is valid. */
export const MAX_INTERVALS: Record<Frequency, number> = {
  daily: 365,
  weekly: 52,
  monthly: 12,
  yearly: 10,
}

const WHOLE_NUMBER_PATTERN = /^\d+$/

export const RECURRING_FIELDS = [
  'name',
  'type',
  'account_id',
  'category_id',
  'amount',
  'payee',
  'frequency',
  'interval',
  'start_date',
  'end_date',
  'auto_post',
] as const

/** `"2"` → `2`; `null` unless it is a whole number from 1 to `max`. */
export function parseInterval(text: string, max = MAX_INTERVAL): number | null {
  const trimmed = text.trim()
  if (!WHOLE_NUMBER_PATTERN.test(trimmed)) return null
  const interval = Number(trimmed)
  return interval >= MIN_INTERVAL && interval <= max ? interval : null
}

const baseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      1,
      localized((m) => m.common.validation.enterName),
    )
    .max(
      NAME_MAX_LENGTH,
      localized((m) => m.common.validation.maxCharacters(NAME_MAX_LENGTH)),
    ),
  type: z.enum(RECURRING_TYPES),
  account_id: z.string().min(
    1,
    localized((m) => m.common.validation.chooseAccount),
  ),
  category_id: z.string().min(
    1,
    localized((m) => m.common.validation.chooseCategory),
  ),
  /** As typed, e.g. "12.50". */
  amount: z.string(),
  payee: z
    .string()
    .trim()
    .max(
      PAYEE_MAX_LENGTH,
      localized((m) => m.common.validation.maxCharacters(PAYEE_MAX_LENGTH)),
    ),
  frequency: z.enum(FREQUENCIES),
  /** As typed; the highest number allowed depends on the frequency. */
  interval: z.string(),
  start_date: z.string().refine(
    isIsoDate,
    localized((m) => m.common.validation.chooseDate),
  ),
  has_end_date: z.boolean(),
  /** Only used when `has_end_date` is on. */
  end_date: z.string(),
  auto_post: z.boolean(),
})

export type RecurringFormValues = z.infer<typeof baseSchema>

/** Shared with the "Mark as paid" form. */
export function amountMessage(currency: string): string {
  return positiveAmountMessage(currency, { whole: '1250', decimal: '12.50' })
}

/** `null` unless `text` is an amount above zero in `currency`. */
export function parsePositiveAmount(text: string, currency: string): number | null {
  const amount = parseAmountInput(text, currency)
  return amount !== null && amount > 0 ? amount : null
}

/**
 * The highest interval the form accepts. A payment that already has a longer one keeps it, so its
 * other fields can still be edited.
 */
export function maxIntervalFor(frequency: Frequency, payment: RecurringPayment | null): number {
  const max = MAX_INTERVALS[frequency]
  return payment?.frequency === frequency ? Math.max(max, payment.interval) : max
}

/**
 * The amount's allowed decimals depend on the chosen account's currency, and the highest interval
 * on the frequency. `payment` is the one being edited, if any.
 */
export function makeRecurringSchema(
  accounts: readonly Account[],
  payment: RecurringPayment | null = null,
) {
  return baseSchema.superRefine((values, context) => {
    const maxInterval = maxIntervalFor(values.frequency, payment)
    if (parseInterval(values.interval, maxInterval) === null) {
      context.addIssue({
        code: 'custom',
        path: ['interval'],
        message: currentMessages().recurring.form.intervalError(MIN_INTERVAL, maxInterval),
      })
    }
    const account = accounts.find((candidate) => candidate.id === values.account_id)
    if (account && parsePositiveAmount(values.amount, account.currency) === null) {
      context.addIssue({
        code: 'custom',
        path: ['amount'],
        message: amountMessage(account.currency),
      })
    }
    if (!values.has_end_date) return
    if (!isIsoDate(values.end_date)) {
      context.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: currentMessages().common.validation.chooseDate,
      })
    } else if (isIsoDate(values.start_date) && values.end_date < values.start_date) {
      // ISO dates sort as text.
      context.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: currentMessages().recurring.form.endBeforeStart,
      })
    }
  })
}

export function toRecurringFormValues(
  payment: RecurringPayment | null,
  defaults: { accountId: string; today: string },
): RecurringFormValues {
  if (!payment) {
    return {
      name: '',
      type: 'expense',
      account_id: defaults.accountId,
      category_id: '',
      amount: '',
      payee: '',
      frequency: 'monthly',
      interval: String(MIN_INTERVAL),
      start_date: defaults.today,
      has_end_date: false,
      end_date: '',
      auto_post: false,
    }
  }
  return {
    name: payment.name,
    type: payment.type,
    account_id: payment.account_id,
    category_id: payment.category_id,
    amount: minorUnitsToDecimalString(payment.amount_minor, payment.currency),
    payee: payment.payee ?? '',
    frequency: payment.frequency,
    interval: String(payment.interval),
    start_date: payment.start_date,
    has_end_date: payment.end_date !== null,
    end_date: payment.end_date ?? '',
    auto_post: payment.auto_post,
  }
}

function amountMinor(values: RecurringFormValues, accounts: readonly Account[]): number {
  const account = accounts.find((candidate) => candidate.id === values.account_id)
  // The schema already checked the amount against this account's currency.
  return account ? (parsePositiveAmount(values.amount, account.currency) ?? 0) : 0
}

function endDate(values: RecurringFormValues): string | null {
  return values.has_end_date ? values.end_date : null
}

export function toRecurringCreate(
  values: RecurringFormValues,
  accounts: readonly Account[],
): RecurringPaymentCreate {
  return {
    name: values.name,
    type: values.type,
    account_id: values.account_id,
    category_id: values.category_id,
    amount_minor: amountMinor(values, accounts),
    payee: values.payee || null,
    frequency: values.frequency,
    interval: parseInterval(values.interval) ?? MIN_INTERVAL,
    start_date: values.start_date,
    end_date: endDate(values),
    auto_post: values.auto_post,
  }
}

/** Only what changed. Clearing the payee or end date sends `null`. The type is never sent. */
export function toRecurringUpdate(
  values: RecurringFormValues,
  payment: RecurringPayment,
  accounts: readonly Account[],
): RecurringPaymentUpdate {
  const update: RecurringPaymentUpdate = {}
  if (values.name !== payment.name) update.name = values.name
  if (values.account_id !== payment.account_id) update.account_id = values.account_id
  if (values.category_id !== payment.category_id) update.category_id = values.category_id
  const amount = amountMinor(values, accounts)
  if (amount !== payment.amount_minor) update.amount_minor = amount
  const payee = values.payee || null
  if (payee !== payment.payee) update.payee = payee
  if (values.frequency !== payment.frequency) update.frequency = values.frequency
  const interval = parseInterval(values.interval) ?? payment.interval
  if (interval !== payment.interval) update.interval = interval
  if (values.start_date !== payment.start_date) update.start_date = values.start_date
  const end = endDate(values)
  if (end !== payment.end_date) update.end_date = end
  if (values.auto_post !== payment.auto_post) update.auto_post = values.auto_post
  return update
}

/** "Mark as paid": the amount and date of the transaction that pays the occurrence. */
export function makePaySchema(currency: string) {
  return z.object({
    amount: z.string().refine((value) => parsePositiveAmount(value, currency) !== null, {
      error: () => amountMessage(currency),
    }),
    occurred_on: z.string().refine(
      isIsoDate,
      localized((m) => m.common.validation.chooseDate),
    ),
  })
}

export type PayFormValues = z.infer<ReturnType<typeof makePaySchema>>

export const PAY_FIELDS = ['amount', 'occurred_on'] as const

export function toPayFormValues(payment: RecurringPayment, today: string): PayFormValues {
  return {
    amount: minorUnitsToDecimalString(payment.amount_minor, payment.currency),
    occurred_on: today,
  }
}

export function toRecurringPay(values: PayFormValues, currency: string): RecurringPaymentPay {
  return {
    amount_minor: parsePositiveAmount(values.amount, currency) ?? 0,
    occurred_on: values.occurred_on,
  }
}
