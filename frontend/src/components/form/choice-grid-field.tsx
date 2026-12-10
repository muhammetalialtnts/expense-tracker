import { RadioGroup as RadioGroupPrimitive } from 'radix-ui'
import { type ReactNode, useId } from 'react'
import { type Control, Controller, type FieldValues, type Path } from 'react-hook-form'

import { FieldError, FieldLegend, FieldSet } from '@/components/ui/field'
import { cn } from '@/lib/utils'

export interface ChoiceOption {
  value: string
  /** Read by screen readers and shown as a tooltip; the button itself shows `content`. */
  label: string
  content: ReactNode
}

interface ChoiceGridFieldProps<Values extends FieldValues> {
  control: Control<Values>
  name: Path<Values>
  label: string
  options: readonly ChoiceOption[]
}

/**
 * A radio group drawn as a grid of square buttons (colour swatches, icons). Arrow keys move
 * between them like any radio group.
 */
export function ChoiceGridField<Values extends FieldValues>({
  control,
  name,
  label,
  options,
}: ChoiceGridFieldProps<Values>) {
  const errorId = `${useId()}-error`

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FieldSet data-invalid={fieldState.invalid}>
          <FieldLegend variant="label">{label}</FieldLegend>
          <RadioGroupPrimitive.Root
            ref={field.ref}
            name={field.name}
            value={field.value}
            onValueChange={field.onChange}
            aria-label={label}
            aria-invalid={fieldState.invalid}
            aria-describedby={fieldState.error ? errorId : undefined}
            className="flex flex-wrap gap-2"
          >
            {options.map((option) => (
              <RadioGroupPrimitive.Item
                key={option.value}
                value={option.value}
                aria-label={option.label}
                title={option.label}
                className={cn(
                  'flex size-9 items-center justify-center rounded-md border outline-none',
                  'focus-visible:ring-3 focus-visible:ring-ring/50',
                  'data-[state=checked]:border-foreground data-[state=checked]:ring-2 data-[state=checked]:ring-foreground/30',
                )}
              >
                {option.content}
              </RadioGroupPrimitive.Item>
            ))}
          </RadioGroupPrimitive.Root>
          <FieldError id={errorId} errors={[fieldState.error]} />
        </FieldSet>
      )}
    />
  )
}
