import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'

import { DateField } from '@/components/form/date-field'
import { FormError } from '@/components/form/form-error'
import { SelectField } from '@/components/form/select-field'
import { SwitchField } from '@/components/form/switch-field'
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Account } from '@/features/accounts/api'
import { applyServerErrors, SERVER_ERROR_KEY } from '@/features/auth/form-errors'
import type { Category } from '@/features/categories/api'
import { getAccountOptions, getCategoryOptions } from '@/features/transactions/transaction-form'
import { ApiError } from '@/lib/api-client'

import { type RecurringPayment, useCreateRecurringPayment, useUpdateRecurringPayment } from '../api'
import {
  FREQUENCIES,
  FREQUENCY_LABELS,
  formatFrequency,
  RECURRING_TYPE_LABELS,
  RECURRING_TYPES,
} from '../recurring-display'
import { RecurringErrorCode } from '../recurring-errors'
import {
  makeRecurringSchema,
  MAX_INTERVAL,
  MIN_INTERVAL,
  parseInterval,
  RECURRING_FIELDS,
  type RecurringFormValues,
  toRecurringCreate,
  toRecurringFormValues,
  toRecurringUpdate,
} from '../recurring-form'

const FREQUENCY_OPTIONS = FREQUENCIES.map((value) => ({ value, label: FREQUENCY_LABELS[value] }))

interface RecurringFormDialogProps {
  onOpenChange: (open: boolean) => void
  /** The payment to edit, or `null` to add one. */
  payment: RecurringPayment | null
  accounts: readonly Account[]
  categories: readonly Category[]
  /** Today in the user's time zone: the start date a new payment begins with. */
  today: string
}

/** Add or edit a recurring payment. Mount it with a `key` per payment so each opens fresh. */
export function RecurringFormDialog({
  onOpenChange,
  payment,
  accounts,
  categories,
  today,
}: RecurringFormDialogProps) {
  const isEditing = payment !== null
  const createPayment = useCreateRecurringPayment()
  const updatePayment = useUpdateRecurringPayment()
  const schema = useMemo(() => makeRecurringSchema(accounts), [accounts])
  const firstActive = accounts.find((account) => !account.is_archived)
  const form = useForm<RecurringFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toRecurringFormValues(payment, { accountId: firstActive?.id ?? '', today }),
  })
  const { isSubmitting, errors } = form.formState
  const [type, accountId, frequency, interval, hasEndDate] = useWatch({
    control: form.control,
    name: ['type', 'account_id', 'frequency', 'interval', 'has_end_date'],
  })
  const currency = accounts.find((account) => account.id === accountId)?.currency
  const accountOptions = getAccountOptions(accounts, payment?.account_id)
  const categoryOptions = getCategoryOptions(categories, type)
  const intervalNumber = parseInterval(interval)

  const changeType = (next: string) => {
    const nextType = RECURRING_TYPES.find((candidate) => candidate === next)
    if (!nextType) return
    form.setValue('type', nextType)
    // Expense and income categories differ.
    form.setValue('category_id', '')
    form.clearErrors('category_id')
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (isEditing) {
        const changes = toRecurringUpdate(values, payment, accounts)
        if (Object.keys(changes).length > 0) {
          await updatePayment.mutateAsync({ id: payment.id, body: changes })
          toast.success('Recurring payment saved.')
        }
      } else {
        await createPayment.mutateAsync(toRecurringCreate(values, accounts))
        toast.success('Recurring payment added.')
      }
      onOpenChange(false)
    } catch (error) {
      // The API explains rule violations (e.g. a schedule with no due date) in plain words.
      if (error instanceof ApiError && error.code === RecurringErrorCode.invalid) {
        form.setError(SERVER_ERROR_KEY, { message: error.message })
        return
      }
      applyServerErrors(form.setError, error, RECURRING_FIELDS)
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
                {isEditing ? 'Edit recurring payment' : 'New recurring payment'}
              </DialogTitle>
              <DialogDescription>
                {isEditing
                  ? `This is a recurring ${RECURRING_TYPE_LABELS[type].toLowerCase()}; the type can’t be changed.`
                  : 'Rent, subscriptions, salary: anything that repeats on a schedule.'}
              </DialogDescription>
            </DialogHeader>
            {isEditing ? null : (
              <Tabs value={type} onValueChange={changeType}>
                <TabsList className="w-full" aria-label="Type">
                  {RECURRING_TYPES.map((option) => (
                    <TabsTrigger key={option} value={option}>
                      {RECURRING_TYPE_LABELS[option]}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            )}
            <TextField control={form.control} name="name" label="Name" autoComplete="off" />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="account_id"
                label="Account"
                options={accountOptions}
                placeholder="Choose an account"
              />
              <SelectField
                control={form.control}
                name="category_id"
                label="Category"
                options={categoryOptions}
                placeholder="Choose a category"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="amount"
                label={currency ? `Amount (${currency})` : 'Amount'}
                autoComplete="off"
              />
              <TextField
                control={form.control}
                name="payee"
                label={type === 'income' ? 'From (optional)' : 'Payee (optional)'}
                autoComplete="off"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="frequency"
                label="Frequency"
                options={FREQUENCY_OPTIONS}
              />
              <TextField
                control={form.control}
                name="interval"
                label="Interval"
                autoComplete="off"
                description={
                  intervalNumber === null
                    ? `A whole number from ${String(MIN_INTERVAL)} to ${String(MAX_INTERVAL)}.`
                    : formatFrequency(frequency, intervalNumber)
                }
              />
            </div>
            <DateField control={form.control} name="start_date" label="Start date" />
            <SwitchField
              control={form.control}
              name="has_end_date"
              label="Ends on a date"
              description="Leave off to repeat until you delete or pause it."
            />
            {hasEndDate ? (
              <DateField control={form.control} name="end_date" label="End date" />
            ) : null}
            <SwitchField
              control={form.control}
              name="auto_post"
              label="Post automatically"
              description="Record the transaction on each due date without asking."
            />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting || accountOptions.length === 0}>
                {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Add recurring payment'}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
