import { currentLocale } from '@/i18n/current'

/** Enough to tell days apart, for a rate of 51 as well as one of 0.00075. */
const RATE_DIGITS = 5

/** `("51.0035", "TRY")` → `"₺51.004"`. The rate is a decimal string from the API. */
export function formatRate(rate: string, currency: string): string {
  const formatter = new Intl.NumberFormat(currentLocale(), {
    style: 'currency',
    currency,
    maximumSignificantDigits: RATE_DIGITS,
  })
  // Intl accepts exact decimal strings; the cast only satisfies older lib typings.
  return formatter.format(rate as Intl.StringNumericLiteral)
}
