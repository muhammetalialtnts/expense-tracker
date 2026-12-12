import type { components } from '@/lib/api-types'

export type Conversion = components['schemas']['ConversionRead']

/**
 * Whether a converted answer is too empty to show as a total. Without any rate nothing could be
 * converted, and when every amount belongs to a currency without a rate the total would be a zero
 * that is not true. Pages then explain it instead of showing numbers.
 */
export function cannotShowTotal(
  conversion: Conversion | null | undefined,
  hasAmounts: boolean,
): boolean {
  if (!conversion || conversion.missing_currencies.length === 0) return false
  return conversion.rate_date === null || !hasAmounts
}
