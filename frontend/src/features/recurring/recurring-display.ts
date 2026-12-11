import type { Frequency, RecurringStatus, RecurringType } from './api'

export const FREQUENCIES = [
  'daily',
  'weekly',
  'monthly',
  'yearly',
] as const satisfies readonly Frequency[]
export const RECURRING_TYPES = ['expense', 'income'] as const satisfies readonly RecurringType[]

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
}

const FREQUENCY_UNITS: Record<Frequency, { one: string; other: string }> = {
  daily: { one: 'day', other: 'days' },
  weekly: { one: 'week', other: 'weeks' },
  monthly: { one: 'month', other: 'months' },
  yearly: { one: 'year', other: 'years' },
}

/** `("weekly", 2)` → `"Every 2 weeks"`; `("monthly", 1)` → `"Every month"`. */
export function formatFrequency(frequency: Frequency, interval: number): string {
  const unit = FREQUENCY_UNITS[frequency]
  return interval === 1 ? `Every ${unit.one}` : `Every ${String(interval)} ${unit.other}`
}

export const STATUS_LABELS: Record<RecurringStatus, string> = {
  active: 'Active',
  paused: 'Paused',
  ended: 'Ended',
}

export const RECURRING_TYPE_LABELS: Record<RecurringType, string> = {
  expense: 'Expense',
  income: 'Income',
}
