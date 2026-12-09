/**
 * Money display helpers. The API sends amounts as integer minor units (e.g. cents) plus an
 * ISO 4217 currency code; these helpers only turn that into text for people to read.
 *
 * Formatting goes through a decimal *string*, never `amountMinor / 100`, so no floating-point
 * error can creep into what users see.
 */

/** Number of decimal places the currency uses (2 for USD, 0 for JPY, 3 for KWD). */
export function currencyExponent(currency: string): number {
  const formatter = new Intl.NumberFormat('en', { style: 'currency', currency })
  return formatter.resolvedOptions().maximumFractionDigits ?? 2
}

/** `1234` minor units of USD → `"12.34"`; works for any exponent and negative amounts. */
export function minorUnitsToDecimalString(amountMinor: number, currency: string): string {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError(`Expected an integer amount in minor units, got ${String(amountMinor)}`)
  }
  const exponent = currencyExponent(currency)
  const sign = amountMinor < 0 ? '-' : ''
  const digits = Math.abs(amountMinor)
    .toString()
    .padStart(exponent + 1, '0')
  if (exponent === 0) return `${sign}${digits}`

  const whole = digits.slice(0, -exponent)
  const fraction = digits.slice(-exponent)
  return `${sign}${whole}.${fraction}`
}

interface FormatMoneyOptions {
  /** BCP 47 locale; defaults to the browser's. */
  locale?: string
  /** `"+12.00"` style for incomes, etc. */
  signDisplay?: Intl.NumberFormatOptions['signDisplay']
}

/** Locale-aware display, e.g. `formatMoney(123456, 'TRY', { locale: 'tr-TR' })` → `"₺1.234,56"`. */
export function formatMoney(
  amountMinor: number,
  currency: string,
  { locale, signDisplay }: FormatMoneyOptions = {},
): string {
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    ...(signDisplay && { signDisplay }),
  })
  // Intl accepts exact decimal strings; the cast only satisfies older lib typings.
  return formatter.format(
    minorUnitsToDecimalString(amountMinor, currency) as Intl.StringNumericLiteral,
  )
}
