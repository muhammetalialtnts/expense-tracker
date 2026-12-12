import { XIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useMessages } from '@/i18n/language-context'
import { formatIsoDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

import { type LatestRates, useLatestRates } from '../api'
import { formatRate } from '../format-rate'
import { setRateBarVisible, useRateBarVisible } from '../rate-bar-preference'

interface RateListProps {
  latest: LatestRates
  /** The second copy, which follows the first so the line never has an end. */
  isCopy?: boolean
}

function RateList({ latest, isCopy = false }: RateListProps) {
  const { exchangeRates } = useMessages()
  return (
    <ul
      aria-hidden={isCopy || undefined}
      className={cn(
        'flex min-w-full shrink-0 animate-marquee items-center justify-around group-hover:[animation-play-state:paused] motion-reduce:animate-none',
        isCopy && 'motion-reduce:hidden',
      )}
    >
      {latest.rate_date ? (
        <li className="px-4">{exchangeRates.asOf(formatIsoDate(latest.rate_date))}</li>
      ) : null}
      {latest.rates.map(({ currency, rate }) => (
        <li key={currency} className="px-4">
          {currency}{' '}
          <span className="font-medium text-foreground tabular-nums">
            {formatRate(rate, latest.base_currency)}
          </span>
        </li>
      ))}
    </ul>
  )
}

function VisibleRateBar({ baseCurrency }: { baseCurrency: string }) {
  const { exchangeRates } = useMessages()
  const { data: latest } = useLatestRates(baseCurrency)
  // An extra: while loading, after an error or without rates there is simply no bar.
  if (!latest || latest.rates.length === 0) return null

  return (
    <section
      aria-label={exchangeRates.title}
      className="flex h-8 items-center border-b bg-muted/40 text-xs text-muted-foreground"
    >
      {/* People who prefer reduced motion get a still line that they can scroll themselves. */}
      <div className="group flex min-w-0 flex-1 overflow-hidden whitespace-nowrap motion-reduce:overflow-x-auto">
        <RateList latest={latest} />
        <RateList latest={latest} isCopy />
      </div>
      <Button
        variant="ghost"
        size="icon-xs"
        className="mx-1"
        aria-label={exchangeRates.close}
        onClick={() => {
          setRateBarVisible(false)
          toast(exchangeRates.closedToast)
        }}
      >
        <XIcon />
      </Button>
    </section>
  )
}

/** The newest exchange rates, scrolling slowly above the header until the person closes them. */
export function RateBar() {
  const { user } = useAuth()
  const isVisible = useRateBarVisible()
  return user && isVisible ? <VisibleRateBar baseCurrency={user.default_currency} /> : null
}
