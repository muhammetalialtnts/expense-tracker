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

import { type RecurringPayment, useDeleteRecurringPayment } from '../api'
import { recurringErrorMessage } from '../recurring-errors'

interface DeleteRecurringDialogProps {
  payment: RecurringPayment
  onOpenChange: (open: boolean) => void
}

export function DeleteRecurringDialog({ payment, onOpenChange }: DeleteRecurringDialogProps) {
  const deletePayment = useDeleteRecurringPayment()
  const [error, setError] = useState<string | null>(null)
  const isDeleting = deletePayment.isPending

  const onDelete = async () => {
    setError(null)
    try {
      await deletePayment.mutateAsync(payment.id)
    } catch (caught) {
      setError(recurringErrorMessage(caught))
      return
    }
    toast.success(`${payment.name} deleted.`)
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
          <AlertDialogTitle>Delete {payment.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            It stops repeating and won’t be posted again. Transactions it already recorded are kept,
            so your history and balances don’t change. This can’t be undone.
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
