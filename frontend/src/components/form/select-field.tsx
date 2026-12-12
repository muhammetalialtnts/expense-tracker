import { useId } from 'react'
import { type Control, Controller, type FieldValues, type Path } from 'react-hook-form'

import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export interface SelectOption {
  value: string
  label: string
}

interface SelectFieldProps<Values extends FieldValues> {
  control: Control<Values>
  name: Path<Values>
  label: string
  options: readonly SelectOption[]
  description?: string
  /** Shown while nothing is chosen (the value is an empty string). */
  placeholder?: string
  /** Runs after the form has the new value, e.g. to fill in fields that depend on it. */
  onValueChange?: (value: string) => void
}

/** A labelled select for short option lists (use `ComboboxField` when searching helps). */
export function SelectField<Values extends FieldValues>({
  control,
  name,
  label,
  options,
  description,
  placeholder,
  onValueChange,
}: SelectFieldProps<Values>) {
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
            <Select
              name={field.name}
              value={field.value}
              onValueChange={(value) => {
                field.onChange(value)
                onValueChange?.(value)
              }}
            >
              <SelectTrigger
                ref={field.ref}
                id={id}
                onBlur={field.onBlur}
                aria-invalid={fieldState.invalid}
                aria-describedby={describedBy || undefined}
                className="w-full"
              >
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
              <SelectContent>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
