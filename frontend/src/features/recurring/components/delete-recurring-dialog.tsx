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
import { useMessages } from '@/i18n/language-context'

interface DeleteRecurringDialogProps {
  payment: RecurringPayment
  onOpenChange: (open: boolean) => void
}

export function DeleteRecurringDialog({ payment, onOpenChange }: DeleteRecurringDialogProps) {
  const { common, recurring: text } = useMessages()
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
    toast.success(text.deletedToast(payment.name))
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
          <AlertDialogTitle>{text.remove.title(payment.name)}</AlertDialogTitle>
          <AlertDialogDescription>{text.remove.description}</AlertDialogDescription>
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
