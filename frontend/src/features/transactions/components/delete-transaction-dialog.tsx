import { useState } from 'react'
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
import { toServerFormErrors } from '@/features/auth/form-errors'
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
  const isDeleting = deleteTransaction.isPending
  const { common, transactions: text } = useMessages()

  const onDelete = async () => {
    setError(null)
    try {
      await deleteTransaction.mutateAsync(transaction.id)
    } catch (caught) {
      setError(toServerFormErrors(caught, []).form)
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
        <FormError message={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>{common.cancel}</AlertDialogCancel>
          <Button variant="destructive" disabled={isDeleting} onClick={() => void onDelete()}>
            {isDeleting ? common.deleting : common.delete}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
