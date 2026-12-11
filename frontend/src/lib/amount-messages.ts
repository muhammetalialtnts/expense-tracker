import { currentMessages } from '@/i18n/current'

import { currencyExponent } from './money'

/** "Enter an amount with up to 2 decimals…" for the currency, in the active language. */
export function amountFormatMessage(currency: string): string {
  const { validation } = currentMessages().common
  const decimals = currencyExponent(currency)
  return decimals === 0 ? validation.wholeAmount : validation.decimalAmount(decimals)
}

/** "Enter an amount above zero…" with an example in the currency's precision. */
export function positiveAmountMessage(
  currency: string,
  examples: { whole: string; decimal: string },
): string {
  const { validation } = currentMessages().common
  const decimals = currencyExponent(currency)
  return decimals === 0
    ? validation.positiveWhole(examples.whole)
    : validation.positiveDecimal(decimals, examples.decimal)
}
