import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo } from 'react'
import { type Control, Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'

import { ComboboxField } from '@/components/form/combobox-field'
import { FormError } from '@/components/form/form-error'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { applyServerErrors, type CodeFieldErrors } from '@/features/auth/form-errors'
import { getCurrencyOptions } from '@/lib/currencies'

import { type Budget, useCreateBudget, useUpdateBudget } from '../api'
import {
  BUDGET_FIELDS,
  type BudgetFormValues,
  budgetFormSchema,
  type CategoryOption,
  toBudgetCreate,
  toBudgetFormValues,
  toBudgetUpdate,
} from '../budget-form'
import { formatMonth } from '../budget-month'
import { BudgetCategoryField } from './budget-category-field'

type BudgetField = (typeof BUDGET_FIELDS)[number]

const CODE_FIELDS: CodeFieldErrors<BudgetField> = {
  BUDGET_ALREADY_EXISTS: {
    field: 'category_id',
    message: 'This category already has a budget this month. Edit that one instead.',
  },
  INVALID_BUDGET: {
    field: 'category_id',
    message: 'Choose one of your expense categories.',
  },
}

interface BudgetFormDialogProps {
  onOpenChange: (open: boolean) => void
  /** The budget to edit, or `null` to add one for `month`. */
  budget: Budget | null
  /** "Food" or "Food › Groceries"; only used when editing. */
  categoryLabel: string
  month: string
  /** Categories that can still get a budget this month. */
  categoryOptions: readonly CategoryOption[]
  defaultCurrency: string
}

/** Add or edit a budget. Mount it with a `key` per budget so each opens with fresh values. */
export function BudgetFormDialog({
  onOpenChange,
  budget,
  categoryLabel,
  month,
  categoryOptions,
  defaultCurrency,
}: BudgetFormDialogProps) {
  const isEditing = budget !== null
  const createBudget = useCreateBudget()
  const updateBudget = useUpdateBudget()
  const currencyOptions = useMemo(() => getCurrencyOptions(), [])
  const form = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetFormSchema),
    defaultValues: toBudgetFormValues(budget, defaultCurrency),
  })
  const { isSubmitting, errors } = form.formState
  const currency = useWatch({ control: form.control, name: 'currency' })
  const monthName = formatMonth(month)

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (isEditing) {
        const changes = toBudgetUpdate(values, budget)
        if (Object.keys(changes).length > 0) {
          await updateBudget.mutateAsync({ id: budget.id, body: changes })
          toast.success('Budget saved.')
        }
      } else {
        await createBudget.mutateAsync(toBudgetCreate(values, month))
        toast.success('Budget added.')
      }
      onOpenChange(false)
    } catch (error) {
      applyServerErrors(form.setError, error, BUDGET_FIELDS, CODE_FIELDS)
    }
  })

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        // Keep the dialog up while saving so the outcome is never hidden.
        if (!isSubmitting) onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <form noValidate onSubmit={(event) => void onSubmit(event)}>
          <FieldGroup>
            <DialogHeader>
              <DialogTitle>
                {isEditing ? `Edit ${categoryLabel} budget` : `New budget for ${monthName}`}
              </DialogTitle>
              <DialogDescription>
                {isEditing
                  ? `${monthName}, in ${budget.currency}. Only the amount and rollover can change.`
                  : 'A spending limit for one expense category. Its subcategories count too.'}
              </DialogDescription>
            </DialogHeader>
            {isEditing ? null : (
              <BudgetCategoryField
                control={form.control}
                options={categoryOptions}
                description={
                  categoryOptions.length === 0
                    ? 'Every expense category already has a budget this month.'
                    : 'Categories that already have a budget this month aren’t listed.'
                }
              />
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="amount"
                label={`Amount (${isEditing ? budget.currency : currency})`}
                autoComplete="off"
              />
              {isEditing ? null : (
                <ComboboxField
                  control={form.control}
                  name="currency"
                  label="Currency"
                  options={currencyOptions}
                  searchPlaceholder="Search currencies…"
                  emptyMessage="No currency found."
                  description="Only spending in this currency counts."
                />
              )}
            </div>
            <RolloverField control={form.control} />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={isSubmitting || (!isEditing && categoryOptions.length === 0)}
              >
                {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Add budget'}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface RolloverFieldProps {
  control: Control<BudgetFormValues>
}

function RolloverField({ control }: RolloverFieldProps) {
  const id = useId()
  const descriptionId = `${id}-description`
  return (
    <Controller
      control={control}
      name="rollover"
      render={({ field }) => (
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor={id}>Roll over unspent money</FieldLabel>
            <FieldDescription id={descriptionId}>
              What’s left of last month’s budget for this category is added to this one.
            </FieldDescription>
          </FieldContent>
          <Switch
            ref={field.ref}
            id={id}
            name={field.name}
            checked={field.value}
            onCheckedChange={field.onChange}
            onBlur={field.onBlur}
            aria-describedby={descriptionId}
          />
        </Field>
      )}
    />
  )
}
