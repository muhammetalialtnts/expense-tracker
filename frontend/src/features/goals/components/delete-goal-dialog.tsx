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
import { useMessages } from '@/i18n/language-context'
import { formatMoney } from '@/lib/money'

import { type Goal, useDeleteGoal } from '../api'

interface DeleteGoalDialogProps {
  goal: Goal
  onOpenChange: (open: boolean) => void
}

export function DeleteGoalDialog({ goal, onOpenChange }: DeleteGoalDialogProps) {
  const { common, goals } = useMessages()
  const deleteGoal = useDeleteGoal()
  const [error, setError] = useState<string | null>(null)
  const isDeleting = deleteGoal.isPending

  const onDelete = async () => {
    setError(null)
    try {
      await deleteGoal.mutateAsync(goal.id)
    } catch (caught) {
      setError(toServerFormErrors(caught, []).form)
      return
    }
    toast.success(goals.deletedToast)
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
          <AlertDialogTitle>{goals.remove.title(goal.name)}</AlertDialogTitle>
          <AlertDialogDescription>
            {goals.remove.description(formatMoney(goal.saved_minor, goal.currency))}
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
