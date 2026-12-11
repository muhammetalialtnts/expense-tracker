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
import { applyServerErrors, SERVER_ERROR_KEY } from '@/features/auth/form-errors'
import { ApiError } from '@/lib/api-client'
import { formatIsoDate } from '@/lib/dates'

import { type RecurringPayment, usePayRecurringPayment } from '../api'
import { recurringErrorMessage, RecurringErrorCode } from '../recurring-errors'
import {
  makePaySchema,
  PAY_FIELDS,
  type PayFormValues,
  toPayFormValues,
  toRecurringPay,
} from '../recurring-form'
import { useMessages } from '@/i18n/language-context'

/** Shown in the form instead of field errors: the payment changed under the page. */
const CONFLICT_CODES: ReadonlySet<string> = new Set([
  RecurringErrorCode.alreadyPosted,
  RecurringErrorCode.notActive,
  RecurringErrorCode.invalid,
])

interface PayRecurringDialogProps {
  payment: RecurringPayment
  /** Today in the user's time zone: the transaction's default date. */
  today: string
  onOpenChange: (open: boolean) => void
}

/** "Mark as paid": records the occurrence due on `next_due_date` as a transaction. */
export function PayRecurringDialog({ payment, today, onOpenChange }: PayRecurringDialogProps) {
  const { common, recurring: text, transactions } = useMessages()
  const payRecurring = usePayRecurringPayment()
  const schema = useMemo(() => makePaySchema(payment.currency), [payment.currency])
  const form = useForm<PayFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toPayFormValues(payment, today),
  })
  const { isSubmitting, errors } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await payRecurring.mutateAsync({
        id: payment.id,
        body: toRecurringPay(values, payment.currency),
      })
    } catch (error) {
      if (error instanceof ApiError && CONFLICT_CODES.has(error.code)) {
        form.setError(SERVER_ERROR_KEY, { message: recurringErrorMessage(error) })
        return
      }
      applyServerErrors(form.setError, error, PAY_FIELDS)
      return
    }
    toast.success(text.paidToast(payment.name))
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
              <DialogTitle>{text.pay.title(payment.name)}</DialogTitle>
              <DialogDescription>
                {payment.next_due_date
                  ? text.pay.dueDescription(formatIsoDate(payment.next_due_date))
                  : text.pay.description}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="amount"
                label={transactions.form.amountIn(payment.currency)}
                autoComplete="off"
              />
              <DateField control={form.control} name="occurred_on" label={text.pay.paidOn} />
            </div>
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  {common.cancel}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? common.saving : text.pay.submit}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
