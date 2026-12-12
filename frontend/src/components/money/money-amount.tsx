import { useMessages } from '@/i18n/language-context'
import { APPROXIMATE_SIGN, formatMoney } from '@/lib/money'

interface MoneyAmountProps {
  amountMinor: number
  currency: string
  /** Converted from other currencies: shown with a "≈" and read as "approximately". */
  isApproximate?: boolean
}

/** An amount as text. The sign is hidden from screen readers, which hear the word instead. */
export function MoneyAmount({ amountMinor, currency, isApproximate = false }: MoneyAmountProps) {
  const { view } = useMessages().exchangeRates
  const text = formatMoney(amountMinor, currency)
  if (!isApproximate) return text
  return (
    <>
      <span aria-hidden>{APPROXIMATE_SIGN}&nbsp;</span>
      <span className="sr-only">{view.approximately} </span>
      {text}
    </>
  )
}
