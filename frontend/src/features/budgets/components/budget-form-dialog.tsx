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
import { useMessages } from '@/i18n/language-context'
import type { Messages } from '@/i18n/messages'

type BudgetField = (typeof BUDGET_FIELDS)[number]

function codeFields(text: Messages['budgets']['form']): CodeFieldErrors<BudgetField> {
  return {
    BUDGET_ALREADY_EXISTS: { field: 'category_id', message: text.alreadyExists },
    INVALID_BUDGET: { field: 'category_id', message: text.invalidCategory },
  }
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
  const { common, budgets, transactions } = useMessages()
  const text = budgets.form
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
          toast.success(budgets.savedToast)
        }
      } else {
        await createBudget.mutateAsync(toBudgetCreate(values, month))
        toast.success(budgets.addedToast)
      }
      onOpenChange(false)
    } catch (error) {
      applyServerErrors(form.setError, error, BUDGET_FIELDS, codeFields(text))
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
                {isEditing ? text.editTitle(categoryLabel) : text.newTitle(monthName)}
              </DialogTitle>
              <DialogDescription>
                {isEditing ? text.editDescription(monthName, budget.currency) : text.newDescription}
              </DialogDescription>
            </DialogHeader>
            {isEditing ? null : (
              <BudgetCategoryField
                control={form.control}
                options={categoryOptions}
                description={categoryOptions.length === 0 ? text.allBudgeted : text.hidesBudgeted}
              />
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="amount"
                label={transactions.form.amountIn(isEditing ? budget.currency : currency)}
                autoComplete="off"
              />
              {isEditing ? null : (
                <ComboboxField
                  control={form.control}
                  name="currency"
                  label={common.currency}
                  options={currencyOptions}
                  searchPlaceholder={common.searchCurrencies}
                  emptyMessage={common.noCurrency}
                  description={text.currencyHint}
                />
              )}
            </div>
            <SwitchField
              control={form.control}
              name="repeats"
              label={text.repeats}
              hint={budget?.repeats ? text.repeatsEditHint : text.repeatsHint}
            />
            <SwitchField
              control={form.control}
              name="rollover"
              label={text.rollover}
              hint={text.rolloverHint}
            />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  {common.cancel}
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={isSubmitting || (!isEditing && categoryOptions.length === 0)}
              >
                {isSubmitting ? common.saving : isEditing ? common.saveChanges : text.submit}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface SwitchFieldProps {
  control: Control<BudgetFormValues>
  name: 'repeats' | 'rollover'
  label: string
  hint: string
}

function SwitchField({ control, name, label, hint }: SwitchFieldProps) {
  const id = useId()
  const descriptionId = `${id}-description`
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            <FieldDescription id={descriptionId}>{hint}</FieldDescription>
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
