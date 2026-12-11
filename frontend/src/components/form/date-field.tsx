import { CalendarIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { type Control, Controller, type FieldValues, type Path } from 'react-hook-form'

import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatIsoDate, isIsoDate, isoToLocalDate, localDateToIso } from '@/lib/dates'
import { useMessages } from '@/i18n/language-context'
import { useCalendarLocale } from '@/i18n/calendar-locale'

interface DateFieldProps<Values extends FieldValues> {
  control: Control<Values>
  /** Holds an ISO calendar date, `"YYYY-MM-DD"`. */
  name: Path<Values>
  label: string
}

/** A labelled date picker (shadcn Popover + Calendar) bound to react-hook-form. */
export function DateField<Values extends FieldValues>({
  control,
  name,
  label,
}: DateFieldProps<Values>) {
  const [isOpen, setIsOpen] = useState(false)
  const id = useId()
  const { common } = useMessages()
  const calendarLocale = useCalendarLocale()
  const errorId = `${id}-error`

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        // `unknown`: the generic field type is too wide to narrow directly.
        const raw: unknown = field.value
        const value = typeof raw === 'string' && isIsoDate(raw) ? raw : null
        return (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            <Popover open={isOpen} onOpenChange={setIsOpen}>
              <PopoverTrigger asChild>
                <Button
                  ref={field.ref}
                  id={id}
                  type="button"
                  variant="outline"
                  onBlur={field.onBlur}
                  aria-invalid={fieldState.invalid}
                  aria-describedby={fieldState.error ? errorId : undefined}
                  className="w-full justify-start font-normal"
                >
                  <CalendarIcon aria-hidden />
                  {value ? formatIsoDate(value) : common.pickDate}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  locale={calendarLocale}
                  mode="single"
                  selected={value ? isoToLocalDate(value) : undefined}
                  defaultMonth={value ? isoToLocalDate(value) : undefined}
                  onSelect={(date) => {
                    if (!date) return
                    field.onChange(localDateToIso(date))
                    setIsOpen(false)
                  }}
                />
              </PopoverContent>
            </Popover>
            <FieldError id={errorId} errors={[fieldState.error]} />
          </Field>
        )
      }}
    />
  )
}
