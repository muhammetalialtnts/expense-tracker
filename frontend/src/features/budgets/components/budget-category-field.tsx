import { useId } from 'react'
import { type Control, Controller } from 'react-hook-form'

import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CategoryIcon } from '@/features/categories/components/category-icon'

import type { BudgetFormValues, CategoryOption } from '../budget-form'
import { useMessages } from '@/i18n/language-context'

interface BudgetCategoryFieldProps {
  control: Control<BudgetFormValues>
  options: readonly CategoryOption[]
  description: string
}

/**
 * The category select: icons, with subcategories indented under their parent like the categories
 * page. A subcategory reads "Food › Groceries", so the closed select is clear on its own.
 */
export function BudgetCategoryField({ control, options, description }: BudgetCategoryFieldProps) {
  const text = useMessages().budgets.form
  const id = useId()
  const descriptionId = `${id}-description`
  const errorId = `${id}-error`

  return (
    <Controller
      control={control}
      name="category_id"
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id}>{text.category}</FieldLabel>
          <Select name={field.name} value={field.value} onValueChange={field.onChange}>
            <SelectTrigger
              ref={field.ref}
              id={id}
              onBlur={field.onBlur}
              aria-invalid={fieldState.invalid}
              aria-describedby={fieldState.error ? `${descriptionId} ${errorId}` : descriptionId}
              className="w-full"
            >
              <SelectValue placeholder={text.chooseCategory} />
            </SelectTrigger>
            <SelectContent>
              {options.map(({ category, isSubcategory, label }) => (
                <SelectItem
                  key={category.id}
                  value={category.id}
                  className={isSubcategory ? 'ps-7' : undefined}
                >
                  <CategoryIcon name={category.icon} className="size-4" />
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription id={descriptionId}>{description}</FieldDescription>
          <FieldError id={errorId} errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}
