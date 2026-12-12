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
import { useMessages } from '@/i18n/language-context'

import { householdErrorMessage } from '../household-errors'
import { useRecordSettlement } from '../ledger-api'
import {
  makeSettleSchema,
  type Payment,
  type SettleFormValues,
  toSettleFormValues,
  toSettlementCreate,
} from '../settle-form'

interface SettleDialogProps {
  householdId: string
  payment: Payment
  fromName: string
  toName: string
  /** Today in the user's time zone. */
  today: string
  onOpenChange: (open: boolean) => void
}

/**
 * Record a payment between two members. It only notes money that was already handed over: no
 * account and no transaction changes.
 */
export function SettleDialog({
  householdId,
  payment,
  fromName,
  toName,
  today,
  onOpenChange,
}: SettleDialogProps) {
  const { common } = useMessages()
  const text = useMessages().households.settle
  const record = useRecordSettlement(householdId)
  const schema = useMemo(() => makeSettleSchema(payment.currency), [payment.currency])
  const form = useForm<SettleFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toSettleFormValues(payment, today),
  })
  const { isSubmitting, errors } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await record.mutateAsync(toSettlementCreate(values, payment))
    } catch (error) {
      form.setError('root.server', { message: householdErrorMessage(error) })
      return
    }
    toast.success(text.recordedToast)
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
              <DialogTitle>{text.title}</DialogTitle>
              <DialogDescription>{text.description(fromName, toName)}</DialogDescription>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">{text.notice}</p>
            <TextField
              control={form.control}
              name="amount"
              label={text.amount(payment.currency)}
              autoComplete="off"
            />
            <DateField control={form.control} name="occurred_on" label={text.date} />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  {common.cancel}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? common.saving : text.submit}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
