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
import { useMessages } from '@/i18n/language-context'
import { formatMoney } from '@/lib/money'

import { householdErrorMessage } from '../household-errors'
import { type Settlement, useDeleteSettlement } from '../ledger-api'

interface DeleteSettlementDialogProps {
  householdId: string
  settlement: Settlement
  fromName: string
  toName: string
  onOpenChange: (open: boolean) => void
}

export function DeleteSettlementDialog({
  householdId,
  settlement,
  fromName,
  toName,
  onOpenChange,
}: DeleteSettlementDialogProps) {
  const { common, households } = useMessages()
  const text = households.settlements
  const deleteSettlement = useDeleteSettlement(householdId)
  const [error, setError] = useState<string | null>(null)
  const isDeleting = deleteSettlement.isPending

  const onDelete = async () => {
    setError(null)
    try {
      await deleteSettlement.mutateAsync(settlement.id)
    } catch (caught) {
      setError(householdErrorMessage(caught))
      return
    }
    toast.success(text.deletedToast)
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
          <AlertDialogTitle>{text.remove.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {text.remove.description(
              fromName,
              toName,
              formatMoney(settlement.amount_minor, settlement.currency),
            )}
            {settlement.is_in_my_account ? ` ${text.remove.inAccount}` : null}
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
