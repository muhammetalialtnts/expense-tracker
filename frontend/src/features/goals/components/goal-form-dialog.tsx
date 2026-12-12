import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'

import { ComboboxField } from '@/components/form/combobox-field'
import { DateField } from '@/components/form/date-field'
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
import { FieldGroup } from '@/components/ui/field'
import { applyServerErrors } from '@/features/auth/form-errors'
import { useMessages } from '@/i18n/language-context'
import { getCurrencyOptions } from '@/lib/currencies'

import { type Goal, useCreateGoal, useUpdateGoal } from '../api'
import {
  GOAL_FIELDS,
  type GoalFormValues,
  goalFormSchema,
  toGoalCreate,
  toGoalFormValues,
  toGoalUpdate,
} from '../goal-form'

interface GoalFormDialogProps {
  onOpenChange: (open: boolean) => void
  /** The goal to edit, or `null` to add one. */
  goal: Goal | null
  defaultCurrency: string
}

/** Add or edit a goal. Mount it with a `key` per goal so each opens with fresh values. */
export function GoalFormDialog({ onOpenChange, goal, defaultCurrency }: GoalFormDialogProps) {
  const { common, goals, transactions } = useMessages()
  const text = goals.form
  const isEditing = goal !== null
  const createGoal = useCreateGoal()
  const updateGoal = useUpdateGoal()
  const currencyOptions = useMemo(() => getCurrencyOptions(), [])
  const form = useForm<GoalFormValues>({
    resolver: zodResolver(goalFormSchema),
    defaultValues: toGoalFormValues(goal, defaultCurrency),
  })
  const { isSubmitting, errors } = form.formState
  const currency = useWatch({ control: form.control, name: 'currency' })
  const targetDate = useWatch({ control: form.control, name: 'target_date' })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (isEditing) {
        const changes = toGoalUpdate(values, goal)
        if (Object.keys(changes).length > 0) {
          await updateGoal.mutateAsync({ id: goal.id, body: changes })
          toast.success(goals.savedToast)
        }
      } else {
        await createGoal.mutateAsync(toGoalCreate(values))
        toast.success(goals.addedToast)
      }
      onOpenChange(false)
    } catch (error) {
      applyServerErrors(form.setError, error, GOAL_FIELDS)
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
              <DialogTitle>{isEditing ? text.editTitle(goal.name) : text.newTitle}</DialogTitle>
              <DialogDescription>
                {isEditing ? text.editDescription(goal.currency) : text.newDescription}
              </DialogDescription>
            </DialogHeader>
            <TextField
              control={form.control}
              name="name"
              label={text.name}
              autoComplete="off"
              description={text.nameExample}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="amount"
                label={transactions.form.amountIn(isEditing ? goal.currency : currency)}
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
            <div className="flex flex-col items-start gap-2">
              <div className="w-full">
                <DateField
                  control={form.control}
                  name="target_date"
                  label={text.dateLabel}
                  description={text.dateHint}
                />
              </div>
              {targetDate === '' ? null : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    form.setValue('target_date', '', { shouldDirty: true })
                  }}
                >
                  {text.clearDate}
                </Button>
              )}
            </div>
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  {common.cancel}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? common.saving : isEditing ? common.saveChanges : text.submit}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
