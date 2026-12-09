import type { ComboboxOption } from '@/components/form/combobox-field'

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

const DISPLAY_LOCALE = 'en'

const currencyNames = new Intl.DisplayNames([DISPLAY_LOCALE], {
  type: 'currency',
  fallback: 'code',
})

export function isSupportedCurrency(code: string): code is CurrencyCode {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(code)
}

/** "EUR" → "Euro". */
export function getCurrencyName(code: string): string {
  return currencyNames.of(code) ?? code
}

/** "EUR — Euro", searchable by code or name. */
export function getCurrencyOptions(): ComboboxOption[] {
  return SUPPORTED_CURRENCIES.map((code) => ({
    value: code,
    label: `${code} — ${getCurrencyName(code)}`,
  }))
}
