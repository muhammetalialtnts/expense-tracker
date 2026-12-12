import { useState } from 'react'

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
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import { type LastPayment, type RecurringPayment, useUndoRecurringPayment } from '../api'
import { recurringErrorMessage } from '../recurring-errors'
import { showUndoneToast } from '../undo-toast'
import { useMessages } from '@/i18n/language-context'

interface UndoRecurringDialogProps {
  payment: RecurringPayment
  lastPayment: LastPayment
  onOpenChange: (open: boolean) => void
}

/** Confirms undoing the latest payment: its transaction is deleted and it is due again. */
export function UndoRecurringDialog({
  payment,
  lastPayment,
  onOpenChange,
}: UndoRecurringDialogProps) {
  const { common, recurring: text } = useMessages()
  const undoPayment = useUndoRecurringPayment()
  const [error, setError] = useState<string | null>(null)
  const isUndoing = undoPayment.isPending

  const onUndo = async () => {
    setError(null)
    try {
      const undone = await undoPayment.mutateAsync({
        id: payment.id,
        transactionId: lastPayment.transaction_id,
      })
      showUndoneToast(undone, payment.auto_post)
    } catch (caught) {
      setError(recurringErrorMessage(caught))
      return
    }
    onOpenChange(false)
  }

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!isUndoing) onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.undo.title(payment.name)}</AlertDialogTitle>
          <AlertDialogDescription>
            {text.undo.description(
              formatMoney(lastPayment.amount_minor, lastPayment.currency),
              formatIsoDate(lastPayment.occurred_on),
              formatIsoDate(lastPayment.occurrence_date),
            )}
            {payment.auto_post ? ` ${text.undo.autoPostNote}` : ''}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isUndoing}>{common.cancel}</AlertDialogCancel>
          <Button variant="destructive" disabled={isUndoing} onClick={() => void onUndo()}>
            {isUndoing ? text.undo.submitting : text.undo.submit}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
