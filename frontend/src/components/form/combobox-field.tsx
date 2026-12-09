import { ChevronsUpDown } from 'lucide-react'
import { useId, useState } from 'react'
import { type Control, Controller, type FieldValues, type Path } from 'react-hook-form'

import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export interface ComboboxOption {
  value: string
  label: string
  /** Extra words the search should match, e.g. "new york" for "America/New_York". */
  keywords?: string[]
}

interface ComboboxFieldProps<Values extends FieldValues> {
  control: Control<Values>
  name: Path<Values>
  label: string
  options: readonly ComboboxOption[]
  searchPlaceholder: string
  emptyMessage: string
  description?: string
}

/** A labelled, searchable select (shadcn combobox: Popover + Command) bound to react-hook-form. */
export function ComboboxField<Values extends FieldValues>({
  control,
  name,
  label,
  options,
  searchPlaceholder,
  emptyMessage,
  description,
}: ComboboxFieldProps<Values>) {
  const [isOpen, setIsOpen] = useState(false)
  const id = useId()
  const descriptionId = `${id}-description`
  const errorId = `${id}-error`
  const listId = `${id}-list`

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const selected = options.find((option) => option.value === field.value)
        const describedBy = [description ? descriptionId : null, fieldState.error ? errorId : null]
          .filter((value) => value !== null)
          .join(' ')
        const select = (value: string) => {
          field.onChange(value)
          setIsOpen(false)
        }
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
                  role="combobox"
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  aria-invalid={fieldState.invalid}
                  aria-describedby={describedBy || undefined}
                  onBlur={field.onBlur}
                  className="w-full justify-between font-normal"
                >
                  <span className="truncate">{selected?.label ?? field.value}</span>
                  <ChevronsUpDown className="opacity-50" aria-hidden />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                <Command>
                  <CommandInput placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
                  <CommandList id={listId}>
                    <CommandEmpty>{emptyMessage}</CommandEmpty>
                    <CommandGroup>
                      {options.map((option) => (
                        <CommandItem
                          key={option.value}
                          value={option.value}
                          keywords={[option.label, ...(option.keywords ?? [])]}
                          data-checked={option.value === field.value}
                          onSelect={() => {
                            select(option.value)
                          }}
                        >
                          {option.label}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {description ? (
              <FieldDescription id={descriptionId}>{description}</FieldDescription>
            ) : null}
            <FieldError id={errorId} errors={[fieldState.error]} />
          </Field>
        )
      }}
    />
  )
}
