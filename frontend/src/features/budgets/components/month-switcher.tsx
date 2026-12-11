import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'

import { addMonths, formatMonth, isMonth } from '../budget-month'

interface MonthSwitcherProps {
  month: string
  /** This month in the user's time zone. */
  currentMonth: string
  onChange: (month: string) => void
}

/** Previous / next month and a jump back to this month. */
export function MonthSwitcher({ month, currentMonth, onChange }: MonthSwitcherProps) {
  const previous = addMonths(month, -1)
  const next = addMonths(month, 1)

  return (
    <nav aria-label="Budget month" className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label={`Previous month, ${formatMonth(previous)}`}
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
        aria-label={`Next month, ${formatMonth(next)}`}
        disabled={!isMonth(next)}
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
        This month
      </Button>
    </nav>
  )
}
