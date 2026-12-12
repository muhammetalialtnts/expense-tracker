import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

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
import { ApiError } from '@/lib/api-client'
import { formatMoney } from '@/lib/money'

import { type Goal, useAddGoalEntry } from '../api'
import {
  ENTRY_FIELDS,
  type EntryFormValues,
  makeEntrySchema,
  type MoneyDirection,
  toEntryCreate,
  toEntryFormValues,
} from '../goal-money'

const BALANCE_TOO_LOW = 'GOAL_BALANCE_TOO_LOW'

interface GoalMoneyDialogProps {
  goal: Goal
  direction: MoneyDirection
  /** Today in the user's time zone: the entry's default date. */
  today: string
  onOpenChange: (open: boolean) => void
}

/** Add money to a goal or take some out. Nothing moves in any account. */
export function GoalMoneyDialog({ goal, direction, today, onOpenChange }: GoalMoneyDialogProps) {
  const { common, goals, transactions } = useMessages()
  const text = goals.money
  const isAdding = direction === 'add'
  const addEntry = useAddGoalEntry()
  const schema = useMemo(() => makeEntrySchema(goal.currency), [goal.currency])
  const form = useForm<EntryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toEntryFormValues(today),
  })
  const { isSubmitting, errors } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await addEntry.mutateAsync({
        goalId: goal.id,
        body: toEntryCreate(values, goal.currency, direction),
      })
    } catch (error) {
      if (error instanceof ApiError && error.code === BALANCE_TOO_LOW) {
        form.setError('amount', { message: text.tooLow })
        return
      }
      applyServerErrors(form.setError, error, ENTRY_FIELDS)
      return
    }
    toast.success(isAdding ? text.addedToast : text.takenOutToast)
    onOpenChange(false)
  })

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!isSubmitting) onOpenChange(next)
      }}
    >
      <DialogContent>
        <form noValidate onSubmit={(event) => void onSubmit(event)}>
          <FieldGroup>
            <DialogHeader>
              <DialogTitle>
                {isAdding ? text.addTitle(goal.name) : text.takeOutTitle(goal.name)}
              </DialogTitle>
              <DialogDescription>
                {isAdding
                  ? text.addDescription
                  : text.takeOutDescription(formatMoney(goal.saved_minor, goal.currency))}
              </DialogDescription>
            </DialogHeader>
            <TextField
              control={form.control}
              name="amount"
              label={transactions.form.amountIn(goal.currency)}
              autoComplete="off"
            />
            <DateField control={form.control} name="entry_date" label={text.date} />
            <TextField control={form.control} name="note" label={text.note} autoComplete="off" />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  {common.cancel}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? common.saving : isAdding ? text.addSubmit : text.takeOutSubmit}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
