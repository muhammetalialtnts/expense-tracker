import type { ComboboxOption } from '@/components/form/combobox-field'
import { currentLocale } from '@/i18n/current'

/**
 * Currencies the backend accepts (`CURRENCY_EXPONENTS` in backend/app/domain/money.py).
 * Keep the two lists in sync; an endpoint listing them could replace this copy later.
 */
export const SUPPORTED_CURRENCIES = [
  'AED',
  'AUD',
  'BHD',
  'BRL',
  'CAD',
  'CHF',
  'CLP',
  'CNY',
  'CZK',
  'DKK',
  'EUR',
  'GBP',
  'INR',
  'JOD',
  'JPY',
  'KRW',
  'KWD',
  'MXN',
  'NOK',
  'NZD',
  'OMR',
  'PLN',
  'SAR',
  'SEK',
  'SGD',
  'TND',
  'TRY',
  'USD',
  'VND',
  'ZAR',
] as const

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]

const currencyNamesByLocale = new Map<string, Intl.DisplayNames>()

/** One `DisplayNames` per locale: building them is slow and the list is formatted often. */
function currencyNames(locale: string): Intl.DisplayNames {
  let names = currencyNamesByLocale.get(locale)
  if (!names) {
    names = new Intl.DisplayNames([locale], { type: 'currency', fallback: 'code' })
    currencyNamesByLocale.set(locale, names)
  }
  return names
}

export function isSupportedCurrency(code: string): code is CurrencyCode {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(code)
}

/** "EUR" → "Euro" (in the interface language). */
export function getCurrencyName(code: string): string {
  return currencyNames(currentLocale()).of(code) ?? code
}

/** "EUR — Euro", searchable by code or name. */
export function getCurrencyOptions(): ComboboxOption[] {
  return SUPPORTED_CURRENCIES.map((code) => ({
    value: code,
    label: `${code} — ${getCurrencyName(code)}`,
  }))
}
