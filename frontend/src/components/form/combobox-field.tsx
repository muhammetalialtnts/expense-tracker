import { useId } from 'react'
import { type Control, Controller, type FieldValues, type Path } from 'react-hook-form'

import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'

import { Combobox, type ComboboxOption } from './combobox'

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
  const id = useId()
  const descriptionId = `${id}-description`
  const errorId = `${id}-error`

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const describedBy = [description ? descriptionId : null, fieldState.error ? errorId : null]
          .filter((value) => value !== null)
          .join(' ')
        return (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            <Combobox
              id={id}
              value={field.value}
              onValueChange={field.onChange}
              options={options}
              searchPlaceholder={searchPlaceholder}
              emptyMessage={emptyMessage}
              onBlur={field.onBlur}
              isInvalid={fieldState.invalid}
              describedBy={describedBy || undefined}
              triggerRef={field.ref}
            />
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
