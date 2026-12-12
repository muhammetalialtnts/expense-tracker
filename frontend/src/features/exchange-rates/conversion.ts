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

/** One statement for several converted answers: the newest rate used, and everything left out. */
export function mergeConversions(
  conversions: readonly (Conversion | null | undefined)[],
): Conversion | null {
  const known = conversions.filter((conversion) => conversion != null)
  if (known.length === 0) return null
  const dates = known.map((conversion) => conversion.rate_date).filter((date) => date !== null)
  return {
    rate_date: dates.toSorted().at(-1) ?? null,
    missing_currencies: [
      ...new Set(known.flatMap((conversion) => conversion.missing_currencies)),
    ].toSorted(),
  }
}
