import { useId } from 'react'
import { type Control, Controller, type FieldValues, type Path } from 'react-hook-form'

import { Field } from '@/components/ui/field'

import { TagPicker } from './tag-picker'

interface TagFieldProps<Values extends FieldValues> {
  control: Control<Values>
  /** A form value that holds the chosen tag ids (`string[]`). */
  name: Path<Values>
}

/** The tag picker bound to a react-hook-form field of tag ids. */
export function TagField<Values extends FieldValues>({ control, name }: TagFieldProps<Values>) {
  const id = useId()
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field>
          <TagPicker id={id} value={field.value as string[]} onChange={field.onChange} />
        </Field>
      )}
    />
  )
}
