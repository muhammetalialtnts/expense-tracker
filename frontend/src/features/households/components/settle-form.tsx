import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { DateField } from '@/components/form/date-field'
import { FormError } from '@/components/form/form-error'
import { SelectField, type SelectOption } from '@/components/form/select-field'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { useMessages } from '@/i18n/language-context'

import { householdErrorMessage } from '../household-errors'
import { useAddSettlementToAccount, useRecordSettlement } from '../ledger-api'
import {
  makeSettleSchema,
  type Payment,
  type SettleFormValues,
  toSettleFormValues,
  toSettlementAccount,
  toSettlementCreate,
} from '../settle-form'

interface SettleFormProps {
  householdId: string
  payment: Payment
  /** Set when the payment is already recorded, so its amount and date are fixed. */
  settlementId?: string
  isPaying: boolean
  today: string
  accountOptions: readonly SelectOption[]
  categoryOptions: readonly SelectOption[]
  onSubmittingChange: (isSubmitting: boolean) => void
  onDone: () => void
}

export function SettleForm({
  householdId,
  payment,
  settlementId,
  isPaying,
  today,
  accountOptions,
  categoryOptions,
  onSubmittingChange,
  onDone,
}: SettleFormProps) {
  const { common, households } = useMessages()
  const text = households.settle
  const record = useRecordSettlement(householdId)
  const addToAccount = useAddSettlementToAccount(householdId)
  const schema = useMemo(
    () => makeSettleSchema(payment.currency, isPaying),
    [payment.currency, isPaying],
  )
  const onlyAccount = accountOptions.length === 1 ? accountOptions[0]?.value : undefined
  const form = useForm<SettleFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toSettleFormValues(payment, today, onlyAccount ?? ''),
  })
  const { isSubmitting, errors } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    onSubmittingChange(true)
    try {
      if (settlementId === undefined) {
        await record.mutateAsync(toSettlementCreate(values, payment))
      } else {
        await addToAccount.mutateAsync({ settlementId, body: toSettlementAccount(values) })
      }
    } catch (error) {
      form.setError('root.server', { message: householdErrorMessage(error) })
      return
    } finally {
      onSubmittingChange(false)
    }
    toast.success(settlementId === undefined ? text.recordedToast : text.addedToast)
    onDone()
  })

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)}>
      <FieldGroup>
        {settlementId === undefined ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              control={form.control}
              name="amount"
              label={text.amount(payment.currency)}
              autoComplete="off"
            />
            <DateField control={form.control} name="occurred_on" label={text.date} />
          </div>
        ) : null}
        <SelectField
          control={form.control}
          name="account_id"
          label={isPaying ? text.paidFrom : text.receivedIn}
          options={accountOptions}
          placeholder={text.chooseAccount}
        />
        {isPaying ? (
          <SelectField
            control={form.control}
            name="category_id"
            label={text.category}
            options={categoryOptions}
            placeholder={text.chooseCategory}
          />
        ) : null}
        <FormError message={errors.root?.server?.message} />
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={isSubmitting}>
              {common.cancel}
            </Button>
          </DialogClose>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? common.saving
              : settlementId === undefined
                ? text.submit
                : text.addSubmit}
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  )
}
