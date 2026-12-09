import { useId } from 'react'
import { type Control, Controller, type FieldValues, type Path } from 'react-hook-form'

import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

type TextInputType = 'text' | 'email' | 'password'

interface TextFieldProps<Values extends FieldValues> {
  control: Control<Values>
  name: Path<Values>
  label: string
  /** Always set it: password managers and autofill rely on it (`email`, `new-password`, …). */
  autoComplete: string
  type?: TextInputType
  description?: string
}

/** A labelled react-hook-form text input with its description and validation message. */
export function TextField<Values extends FieldValues>({
  control,
  name,
  label,
  autoComplete,
  type = 'text',
  description,
}: TextFieldProps<Values>) {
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
            <Input
              {...field}
              id={id}
              type={type}
              autoComplete={autoComplete}
              aria-invalid={fieldState.invalid}
              aria-describedby={describedBy || undefined}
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
