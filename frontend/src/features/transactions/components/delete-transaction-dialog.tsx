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
import { formatTransactionAmount, TYPE_LABELS } from '../transaction-display'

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
  const label = TYPE_LABELS[transaction.type].toLowerCase()

  const onDelete = async () => {
    setError(null)
    try {
      await deleteTransaction.mutateAsync(transaction.id)
    } catch (caught) {
      setError(toServerFormErrors(caught, []).form)
      return
    }
    toast.success(`${TYPE_LABELS[transaction.type]} deleted.`)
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
          <AlertDialogTitle>Delete this {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            {formatTransactionAmount(transaction)} on {formatIsoDate(transaction.occurred_on)}
            {transaction.payee ? `, ${transaction.payee}` : ''}.{' '}
            {transaction.type === 'transfer'
              ? 'Both accounts’ balances go back to how they were. '
              : ''}
            This can’t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={isDeleting} onClick={() => void onDelete()}>
            {isDeleting ? 'Deleting…' : 'Delete'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
