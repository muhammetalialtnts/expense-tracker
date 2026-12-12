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
import { useMessages } from '@/i18n/language-context'

import { type Receipt, useDeleteReceipt } from '../api'
import { receiptErrorMessage } from '../receipt-errors'

interface DeleteReceiptDialogProps {
  receipt: Receipt
  onOpenChange: (open: boolean) => void
}

export function DeleteReceiptDialog({ receipt, onOpenChange }: DeleteReceiptDialogProps) {
  const { common, receipts: text } = useMessages()
  const deleteReceipt = useDeleteReceipt(receipt.transaction_id)
  const [error, setError] = useState<string | null>(null)

  const onDelete = async () => {
    setError(null)
    try {
      await deleteReceipt.mutateAsync(receipt)
    } catch (caught) {
      setError(receiptErrorMessage(caught))
      return
    }
    onOpenChange(false)
  }

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!deleteReceipt.isPending) onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.remove.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {text.remove.description(receipt.file_name)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteReceipt.isPending}>{common.cancel}</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={deleteReceipt.isPending}
            onClick={() => void onDelete()}
          >
            {deleteReceipt.isPending ? common.deleting : common.delete}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
