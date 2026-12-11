import { useId } from 'react'
import { type Control, Controller, type FieldValues, type Path } from 'react-hook-form'

import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'

interface SwitchFieldProps<Values extends FieldValues> {
  control: Control<Values>
  /** Holds a boolean. */
  name: Path<Values>
  label: string
  description?: string
}

/** A labelled on/off switch bound to react-hook-form, with the label and description beside it. */
export function SwitchField<Values extends FieldValues>({
  control,
  name,
  label,
  description,
}: SwitchFieldProps<Values>) {
  const id = useId()
  const descriptionId = `${id}-description`

  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field orientation="horizontal">
          <Switch
            ref={field.ref}
            id={id}
            name={field.name}
            checked={field.value === true}
            onCheckedChange={field.onChange}
            onBlur={field.onBlur}
            aria-describedby={description ? descriptionId : undefined}
          />
          <FieldContent>
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            {description ? (
              <FieldDescription id={descriptionId}>{description}</FieldDescription>
            ) : null}
          </FieldContent>
        </Field>
      )}
    />
  )
}
