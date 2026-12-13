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
  describeSchedule,
  FREQUENCIES,
  formatFrequency,
  RECURRING_TYPES,
} from '../recurring-display'
import { RecurringErrorCode } from '../recurring-errors'
import {
  makeRecurringSchema,
  maxIntervalFor,
  parseInterval,
  RECURRING_FIELDS,
  type RecurringFormValues,
  toRecurringCreate,
  toRecurringFormValues,
  toRecurringUpdate,
} from '../recurring-form'
import { useMessages } from '@/i18n/language-context'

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
  const { common, recurring: text, transactions } = useMessages()
  const fields = transactions.form
  const frequencyOptions = FREQUENCIES.map((value) => ({
    value,
    label: text.frequencies[value],
  }))
  const isEditing = payment !== null
  const createPayment = useCreateRecurringPayment()
  const updatePayment = useUpdateRecurringPayment()
  const schema = useMemo(() => makeRecurringSchema(accounts, payment), [accounts, payment])
  const firstActive = accounts.find((account) => !account.is_archived)
  const form = useForm<RecurringFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toRecurringFormValues(payment, { accountId: firstActive?.id ?? '', today }),
  })
  const { isSubmitting, errors } = form.formState
  const [type, accountId, frequency, interval, startDate, hasEndDate] = useWatch({
    control: form.control,
    name: ['type', 'account_id', 'frequency', 'interval', 'start_date', 'has_end_date'],
  })
  const currency = accounts.find((account) => account.id === accountId)?.currency
  const accountOptions = getAccountOptions(accounts, payment?.account_id)
  const categoryOptions = getCategoryOptions(categories, type)
  const maxInterval = maxIntervalFor(frequency, payment)
  const intervalNumber = parseInterval(interval, maxInterval)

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
          toast.success(text.savedToast)
        }
      } else {
        await createPayment.mutateAsync(toRecurringCreate(values, accounts))
        toast.success(text.addedToast)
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
              <DialogTitle>{isEditing ? text.form.editTitle : text.form.newTitle}</DialogTitle>
              <DialogDescription>
                {isEditing ? text.form.editDescription[type] : text.form.newDescription}
              </DialogDescription>
            </DialogHeader>
            {isEditing ? null : (
              <Tabs value={type} onValueChange={changeType}>
                <TabsList className="w-full" aria-label={common.type}>
                  {RECURRING_TYPES.map((option) => (
                    <TabsTrigger
                      key={option}
                      value={option}
                      // There are no tab panels: the tabs only change the form below.
                      aria-controls={undefined}
                    >
                      {text.types[option]}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            )}
            <TextField control={form.control} name="name" label={common.name} autoComplete="off" />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="account_id"
                label={fields.account}
                options={accountOptions}
                placeholder={fields.chooseAccount}
              />
              <SelectField
                control={form.control}
                name="category_id"
                label={fields.category}
                options={categoryOptions}
                placeholder={fields.chooseCategory}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="amount"
                label={currency ? fields.amountIn(currency) : fields.amount}
                autoComplete="off"
              />
              <TextField
                control={form.control}
                name="payee"
                label={type === 'income' ? fields.from : fields.payee}
                autoComplete="off"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="frequency"
                label={text.form.frequency}
                options={frequencyOptions}
              />
              <TextField
                control={form.control}
                name="interval"
                label={text.form.interval[frequency]}
                autoComplete="off"
                description={
                  intervalNumber === null
                    ? text.form.intervalHint(formatFrequency(frequency, 1), maxInterval)
                    : formatFrequency(frequency, intervalNumber)
                }
              />
            </div>
            <DateField
              control={form.control}
              name="start_date"
              label={text.form.startDate}
              description={describeSchedule({
                frequency,
                interval: intervalNumber,
                startDate,
                today,
              })}
            />
            <SwitchField
              control={form.control}
              name="has_end_date"
              label={text.form.hasEndDate}
              description={text.form.hasEndDateHint}
            />
            {hasEndDate ? (
              <DateField control={form.control} name="end_date" label={text.form.endDate} />
            ) : null}
            <SwitchField
              control={form.control}
              name="auto_post"
              label={text.form.autoPost}
              description={text.form.autoPostHint}
            />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  {common.cancel}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting || accountOptions.length === 0}>
                {isSubmitting ? common.saving : isEditing ? common.saveChanges : text.form.submit}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
