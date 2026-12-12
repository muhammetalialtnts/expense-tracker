import { currentMessages } from '@/i18n/current'
import {
  formatIsoDate,
  formatIsoWeekday,
  formatIsoYearDay,
  isIsoDate,
  isoToLocalDate,
} from '@/lib/dates'

import type { Frequency, RecurringType } from './api'

export const FREQUENCIES = [
  'daily',
  'weekly',
  'monthly',
  'yearly',
] as const satisfies readonly Frequency[]
export const RECURRING_TYPES = ['expense', 'income'] as const satisfies readonly RecurringType[]

/** `("weekly", 2)` → `"Every 2 weeks"`; `("monthly", 1)` → `"Every month"` (interface language). */
export function formatFrequency(frequency: Frequency, interval: number): string {
  return currentMessages().recurring.every[frequency](interval)
}

/** February has 28 days: later days fall on the last day of shorter months. */
const LAST_DAY_IN_EVERY_MONTH = 28

interface ScheduleValues {
  frequency: Frequency
  /** `null` while what is typed is not valid. */
  interval: number | null
  startDate: string
  today: string
}

/**
 * The schedule in words, so people see which day they picked: "Every month, on day 1. First
 * payment: 1 Jan 2027." Empty until the interval and date are valid.
 */
export function describeSchedule({
  frequency,
  interval,
  startDate,
  today,
}: ScheduleValues): string {
  if (interval === null || !isIsoDate(startDate)) return ''
  const text = currentMessages().recurring.schedule
  const every = formatFrequency(frequency, interval)
  const day = isoToLocalDate(startDate).getDate()
  const when = {
    daily: () => text.daily(every),
    weekly: () => text.weekly(every, formatIsoWeekday(startDate)),
    monthly: () => text.monthly(every, day),
    yearly: () => text.yearly(every, formatIsoYearDay(startDate)),
  }[frequency]()
  const parts = [when]
  if (frequency === 'monthly' && day > LAST_DAY_IN_EVERY_MONTH) parts.push(text.shortMonths)
  // ISO dates sort as text.
  parts.push(startDate >= today ? text.first(formatIsoDate(startDate)) : text.past)
  return parts.join(' ')
}
