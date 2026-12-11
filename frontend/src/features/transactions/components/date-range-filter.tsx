import { CalendarIcon } from 'lucide-react'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'

import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatIsoDate, isoToLocalDate, localDateToIso } from '@/lib/dates'
import { useMessages } from '@/i18n/language-context'
import type { Messages } from '@/i18n/messages'
import { useCalendarLocale } from '@/i18n/calendar-locale'

interface DateRangeFilterProps {
  dateFrom?: string
  dateTo?: string
  onChange: (range: { dateFrom?: string; dateTo?: string }) => void
}

const CALENDAR_MONTHS = 2

function describe(
  text: Messages['transactions']['dateRange'],
  dateFrom?: string,
  dateTo?: string,
): string {
  if (dateFrom && dateTo) {
    return dateFrom === dateTo
      ? formatIsoDate(dateFrom)
      : `${formatIsoDate(dateFrom)} – ${formatIsoDate(dateTo)}`
  }
  if (dateFrom) return text.from(formatIsoDate(dateFrom))
  if (dateTo) return text.until(formatIsoDate(dateTo))
  return text.any
}

/**
 * Pick a start and end day (both inclusive). The list follows each click: the first picks a single
 * day, the second extends it to a range.
 */
export function DateRangeFilter({ dateFrom, dateTo, onChange }: DateRangeFilterProps) {
  const text = useMessages().transactions.dateRange
  const calendarLocale = useCalendarLocale()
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
          aria-label={text.label(describe(text, dateFrom, dateTo))}
        >
          <CalendarIcon aria-hidden />
          <span>{describe(text, dateFrom, dateTo)}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          locale={calendarLocale}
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
              {text.any}
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
