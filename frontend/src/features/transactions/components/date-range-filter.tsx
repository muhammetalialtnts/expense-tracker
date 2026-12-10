import { CalendarIcon } from 'lucide-react'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'

import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatIsoDate, isoToLocalDate, localDateToIso } from '@/lib/dates'

interface DateRangeFilterProps {
  dateFrom?: string
  dateTo?: string
  onChange: (range: { dateFrom?: string; dateTo?: string }) => void
}

const CALENDAR_MONTHS = 2

function describe(dateFrom?: string, dateTo?: string): string {
  if (dateFrom && dateTo) {
    return dateFrom === dateTo
      ? formatIsoDate(dateFrom)
      : `${formatIsoDate(dateFrom)} – ${formatIsoDate(dateTo)}`
  }
  if (dateFrom) return `From ${formatIsoDate(dateFrom)}`
  if (dateTo) return `Until ${formatIsoDate(dateTo)}`
  return 'Any date'
}

/**
 * Pick a start and end day (both inclusive). The list follows each click: the first picks a single
 * day, the second extends it to a range.
 */
export function DateRangeFilter({ dateFrom, dateTo, onChange }: DateRangeFilterProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState<DateRange | undefined>()
  const hasRange = Boolean(dateFrom ?? dateTo)

  const onOpenChange = (open: boolean) => {
    setIsOpen(open)
    // Start from the applied range each time the calendar opens.
    if (open) {
      setDraft({
        from: dateFrom ? isoToLocalDate(dateFrom) : undefined,
        to: dateTo ? isoToLocalDate(dateTo) : undefined,
      })
    }
  }

  const onSelect = (range: DateRange | undefined) => {
    setDraft(range)
    if (!range?.from) {
      onChange({ dateFrom: undefined, dateTo: undefined })
      return
    }
    const dateFrom = localDateToIso(range.from)
    onChange({ dateFrom, dateTo: range.to ? localDateToIso(range.to) : dateFrom })
  }

  return (
    <Popover open={isOpen} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="justify-start font-normal"
          aria-label={`Date range: ${describe(dateFrom, dateTo)}`}
        >
          <CalendarIcon aria-hidden />
          <span>{describe(dateFrom, dateTo)}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="range"
          numberOfMonths={CALENDAR_MONTHS}
          selected={draft}
          defaultMonth={draft?.from}
          onSelect={onSelect}
        />
        {hasRange ? (
          <div className="border-t p-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                onChange({ dateFrom: undefined, dateTo: undefined })
                setIsOpen(false)
              }}
            >
              Any date
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
