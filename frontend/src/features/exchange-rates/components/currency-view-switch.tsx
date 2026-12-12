import { Button } from '@/components/ui/button'
import { useMessages } from '@/i18n/language-context'

import {
  CURRENCY_VIEWS,
  type CurrencyView,
  setCurrencyView,
  useCurrencyView,
} from '../currency-view'

/** Separate currencies or one total; hidden when everything is in the default currency anyway. */
export function CurrencyViewSwitch({ defaultCurrency }: { defaultCurrency: string }) {
  const { view: text } = useMessages().exchangeRates
  const { view, canSwitch } = useCurrencyView(defaultCurrency)
  if (!canSwitch) return null

  const labels: Record<CurrencyView, string> = {
    separate: text.separate,
    converted: text.converted(defaultCurrency),
  }
  return (
    <div role="group" aria-label={text.label} className="flex flex-wrap gap-2">
      {CURRENCY_VIEWS.map((option) => (
        <Button
          key={option}
          size="sm"
          variant={option === view ? 'default' : 'outline'}
          aria-pressed={option === view}
          onClick={() => {
            setCurrencyView(option)
          }}
        >
          {labels[option]}
        </Button>
      ))}
    </div>
  )
}
