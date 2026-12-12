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
import { formatMoney } from '@/lib/money'

import { type Budget, useDeleteBudget } from '../api'
import { formatMonth } from '../budget-month'
import { useMessages } from '@/i18n/language-context'

interface DeleteBudgetDialogProps {
  budget: Budget
  /** "Food" or "Food › Groceries". */
  categoryLabel: string
  onOpenChange: (open: boolean) => void
}

export function DeleteBudgetDialog({
  budget,
  categoryLabel,
  onOpenChange,
}: DeleteBudgetDialogProps) {
  const { common, budgets } = useMessages()
  const deleteBudget = useDeleteBudget()
  const [error, setError] = useState<string | null>(null)
  const isDeleting = deleteBudget.isPending

  const onDelete = async () => {
    setError(null)
    try {
      await deleteBudget.mutateAsync(budget.id)
    } catch (caught) {
      setError(toServerFormErrors(caught, []).form)
      return
    }
    toast.success(budgets.deletedToast)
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
          <AlertDialogTitle>{budgets.remove.title(categoryLabel)}</AlertDialogTitle>
          <AlertDialogDescription>
            {budgets.remove.description(
              formatMoney(budget.amount_minor, budget.currency),
              formatMonth(budget.month),
            )}
            {budget.repeats ? ` ${budgets.remove.stopsRepeating}` : null}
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
