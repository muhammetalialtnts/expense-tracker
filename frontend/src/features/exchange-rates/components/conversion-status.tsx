import { CircleSlash } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { useMessages } from '@/i18n/language-context'
import { formatIsoDate } from '@/lib/dates'

import { type Conversion, cannotShowTotal } from '../conversion'
import { setCurrencyView } from '../currency-view'

interface ConversionStatusProps {
  conversion: Conversion | null | undefined
  /** The currency of the total (the user's default currency). */
  currency: string
  /** Whether the converted answer holds any amount at all. */
  hasAmounts: boolean
}

/**
 * Said once per page: from which day the rates are and what is left out of the total. When
 * nothing can be converted it explains why and offers the way back, instead of showing zeros.
 */
export function ConversionStatus({ conversion, currency, hasAmounts }: ConversionStatusProps) {
  const { view } = useMessages().exchangeRates
  if (!conversion) return null

  const missing = conversion.missing_currencies.join(', ')
  if (cannotShowTotal(conversion, hasAmounts)) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CircleSlash aria-hidden />
          </EmptyMedia>
          <EmptyTitle>{view.noRatesTitle}</EmptyTitle>
          <EmptyDescription>{view.noRatesDescription(currency, missing)}</EmptyDescription>
        </EmptyHeader>
        <Button
          variant="outline"
          onClick={() => {
            setCurrencyView('separate')
          }}
        >
          {view.backToSeparate}
        </Button>
      </Empty>
    )
  }

  return (
    <div role="note" className="flex flex-col gap-1 text-sm text-muted-foreground">
      <p>
        {conversion.rate_date
          ? view.notice(currency, formatIsoDate(conversion.rate_date))
          : view.noticeWithoutDate(currency)}
      </p>
      {missing ? <p>{view.missing(missing)}</p> : null}
    </div>
  )
}
