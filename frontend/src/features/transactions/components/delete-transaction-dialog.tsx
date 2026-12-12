import { useId, useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { useSplit } from '@/features/households/split-api'
import { useRecurringPayment, useUndoRecurringPayment } from '@/features/recurring/api'
import { recurringErrorMessage } from '@/features/recurring/recurring-errors'
import { showUndoneToast } from '@/features/recurring/undo-toast'
import { formatIsoDate } from '@/lib/dates'

import { type Transaction, useDeleteTransaction } from '../api'
import { formatTransactionAmount } from '../transaction-display'
import { useMessages } from '@/i18n/language-context'

interface DeleteTransactionDialogProps {
  transaction: Transaction
  onOpenChange: (open: boolean) => void
}

export function DeleteTransactionDialog({
  transaction,
  onOpenChange,
}: DeleteTransactionDialogProps) {
  const deleteTransaction = useDeleteTransaction()
  const [error, setError] = useState<string | null>(null)
  const undoPayment = useUndoRecurringPayment()
  const recurring = useRecurringPayment(transaction.recurring_payment_id)
  const [isDueAgain, setIsDueAgain] = useState(true)
  // A split expense disappears from the household too: say so.
  const split = useSplit(transaction.type === 'expense' ? transaction.id : null)
  const isDeleting = deleteTransaction.isPending || undoPayment.isPending
  const payment = recurring.data
  /** Only the latest payment can be made due again. */
  const isLastPayment = payment?.last_payment?.transaction_id === transaction.id
  const { common, households, transactions: text } = useMessages()

  const onDelete = async () => {
    setError(null)
    try {
      if (payment && isLastPayment && isDueAgain) {
        const undone = await undoPayment.mutateAsync({
          id: payment.id,
          transactionId: transaction.id,
        })
        showUndoneToast(undone, payment.auto_post)
        onOpenChange(false)
        return
      }
      await deleteTransaction.mutateAsync(transaction.id)
    } catch (caught) {
      setError(recurringErrorMessage(caught))
      return
    }
    toast.success(text.deletedToast(text.types[transaction.type]))
    onOpenChange(false)
  }

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!isDeleting) onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.remove.title(text.typeNouns[transaction.type])}</AlertDialogTitle>
          <AlertDialogDescription>
            {text.remove.summary(
              formatTransactionAmount(transaction),
              formatIsoDate(transaction.occurred_on),
            )}
            {transaction.payee ? `, ${transaction.payee}` : ''}.{' '}
            {transaction.type === 'transfer' ? text.remove.transferNote : ''}
            {text.remove.cannotUndo}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {payment && transaction.occurrence_date ? (
          <RecurringPaymentNote
            name={payment.name}
            dueDate={transaction.occurrence_date}
            isLastPayment={isLastPayment}
            isDueAgain={isDueAgain}
            onDueAgainChange={setIsDueAgain}
          />
        ) : null}
        {split.data ? (
          <p className="text-sm text-muted-foreground">{households.split.deleteNote}</p>
        ) : null}
        <FormError message={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>{common.cancel}</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={isDeleting || recurring.isLoading}
            onClick={() => void onDelete()}
          >
            {isDeleting ? common.deleting : common.delete}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

interface RecurringPaymentNoteProps {
  name: string
  dueDate: string
  isLastPayment: boolean
  isDueAgain: boolean
  onDueAgainChange: (isDueAgain: boolean) => void
}

/** What deleting means for the recurring payment this transaction paid. */
function RecurringPaymentNote({
  name,
  dueDate,
  isLastPayment,
  isDueAgain,
  onDueAgainChange,
}: RecurringPaymentNoteProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const text = useMessages().transactions.remove
  const date = formatIsoDate(dueDate)

  if (!isLastPayment) {
    return <p className="text-sm text-muted-foreground">{text.staysPaid(name, date)}</p>
  }
  return (
    <Field orientation="horizontal">
      <Switch
        id={id}
        checked={isDueAgain}
        onCheckedChange={onDueAgainChange}
        aria-describedby={hintId}
      />
      <FieldContent>
        <FieldLabel htmlFor={id}>{text.dueAgain(name)}</FieldLabel>
        <FieldDescription id={hintId}>{text.dueAgainHint(date)}</FieldDescription>
      </FieldContent>
    </Field>
  )
}
