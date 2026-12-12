import { useState } from 'react'
import { useNavigate } from 'react-router'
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

import { type HouseholdDetail, useLeaveHousehold } from '../api'
import { HOUSEHOLDS_PATH } from '../invite-link'
import { householdErrorMessage } from '../household-errors'

interface LeaveHouseholdDialogProps {
  household: HouseholdDetail
  onOpenChange: (open: boolean) => void
}

export function LeaveHouseholdDialog({ household, onOpenChange }: LeaveHouseholdDialogProps) {
  const { common, households } = useMessages()
  const text = households.leave
  const leave = useLeaveHousehold()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const isLeaving = leave.isPending
  const isLastPerson = household.member_count === 1

  const onLeave = async () => {
    setError(null)
    try {
      await leave.mutateAsync(household.id)
    } catch (caught) {
      // BALANCE_NOT_ZERO is the usual one: it has its own plain explanation.
      setError(householdErrorMessage(caught))
      return
    }
    toast.success(text.leftToast)
    onOpenChange(false)
    await navigate(HOUSEHOLDS_PATH, { replace: true })
  }

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!isLeaving) onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.title(household.name)}</AlertDialogTitle>
          <AlertDialogDescription>
            {text.description}
            {isLastPerson ? ` ${text.lastPerson}` : ''}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLeaving}>{common.cancel}</AlertDialogCancel>
          <Button variant="destructive" disabled={isLeaving} onClick={() => void onLeave()}>
            {text.submit}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
