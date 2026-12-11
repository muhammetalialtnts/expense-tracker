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
    toast.success('Budget deleted.')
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
          <AlertDialogTitle>Delete the {categoryLabel} budget?</AlertDialogTitle>
          <AlertDialogDescription>
            The {formatMoney(budget.amount_minor, budget.currency)} budget for{' '}
            {formatMonth(budget.month)} is removed. Your transactions stay as they are. This can’t
            be undone.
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
