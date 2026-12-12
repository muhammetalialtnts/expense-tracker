/**
 * Money display helpers. The API sends amounts as integer minor units (e.g. cents) plus an
 * ISO 4217 currency code; these helpers only turn that into text for people to read.
 *
 * Formatting goes through a decimal *string*, never `amountMinor / 100`, so no floating-point
 * error can creep into what users see.
 */

import { currentLocale } from '@/i18n/current'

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
  /** BCP 47 locale; defaults to the interface language's. */
  locale?: string
  /** `"+12.00"` style for incomes, etc. */
  signDisplay?: Intl.NumberFormatOptions['signDisplay']
  /** `"compact"` → `"$1.2K"`, for chart axes where space is tight. */
  notation?: 'standard' | 'compact'
}

/** Locale-aware display, e.g. `formatMoney(123456, 'TRY', { locale: 'tr-TR' })` → `"₺1.234,56"`. */
export function formatMoney(
  amountMinor: number,
  currency: string,
  { locale, signDisplay, notation }: FormatMoneyOptions = {},
): string {
  const formatter = new Intl.NumberFormat(locale ?? currentLocale(), {
    style: 'currency',
    currency,
    ...(signDisplay && { signDisplay }),
    ...(notation && { notation }),
  })
  // Intl accepts exact decimal strings; the cast only satisfies older lib typings.
  return formatter.format(
    minorUnitsToDecimalString(amountMinor, currency) as Intl.StringNumericLiteral,
  )
}

/** Put before an amount that was converted from other currencies: it is not exact. */
export const APPROXIMATE_SIGN = '≈'

/** `formatMoney` with a leading "≈", for plain text such as chart axes and tooltips. */
export function formatApproximateMoney(
  amountMinor: number,
  currency: string,
  options: FormatMoneyOptions = {},
): string {
  return `${APPROXIMATE_SIGN}\u00A0${formatMoney(amountMinor, currency, options)}`
}

/** Optional minus, whole part, optional "." or "," and fraction digits. No thousands separators. */
const AMOUNT_INPUT_PATTERN = /^(-?)(\d+)(?:[.,](\d*))?$/

/**
 * What a person typed → integer minor units, or `null` if it isn't a valid amount for the currency.
 * Like the backend's `parse_amount`, extra decimals are rejected rather than rounded
 * (`"10.005"` USD → `null`). Works on the digit string, so no floating-point error is possible.
 */
export function parseAmountInput(input: string, currency: string): number | null {
  const match = AMOUNT_INPUT_PATTERN.exec(input.trim())
  if (!match) return null
  const [, sign = '', whole = '', fraction = ''] = match
  const exponent = currencyExponent(currency)
  if (fraction.length > exponent) return null

  const amountMinor = Number(`${whole}${fraction.padEnd(exponent, '0')}`)
  if (!Number.isSafeInteger(amountMinor)) return null
  return sign === '-' && amountMinor !== 0 ? -amountMinor : amountMinor
}
