import { currentMessages } from '@/i18n/current'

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
