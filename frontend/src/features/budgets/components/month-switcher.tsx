import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'

import { addMonths, formatMonth, isMonth } from '../budget-month'
import { useMessages } from '@/i18n/language-context'

interface MonthSwitcherProps {
  month: string
  /** This month in the user's time zone. */
  currentMonth: string
  /** No month after this one can be chosen. */
  lastMonth?: string
  onChange: (month: string) => void
}

/** Previous / next month and a jump back to this month. */
export function MonthSwitcher({ month, currentMonth, lastMonth, onChange }: MonthSwitcherProps) {
  const text = useMessages().budgets.month
  const previous = addMonths(month, -1)
  const next = addMonths(month, 1)

  return (
    <nav aria-label={text.label} className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label={text.previous(formatMonth(previous))}
        disabled={!isMonth(previous)}
        onClick={() => {
          onChange(previous)
        }}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <h2 className="min-w-40 text-center text-lg font-medium" aria-live="polite">
        {formatMonth(month)}
      </h2>
      <Button
        variant="outline"
        size="icon"
        aria-label={text.next(formatMonth(next))}
        disabled={!isMonth(next) || (lastMonth !== undefined && next > lastMonth)}
        onClick={() => {
          onChange(next)
        }}
      >
        <ChevronRight aria-hidden />
      </Button>
      <Button
        variant="ghost"
        disabled={month === currentMonth}
        onClick={() => {
          onChange(currentMonth)
        }}
      >
        {text.current}
      </Button>
    </nav>
  )
}
