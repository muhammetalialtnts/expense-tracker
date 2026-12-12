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

import { useDeleteNotification } from '../api'

interface DeleteNotificationDialogProps {
  notificationId: string
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}

export function DeleteNotificationDialog({
  notificationId,
  onOpenChange,
  onDeleted,
}: DeleteNotificationDialogProps) {
  const { common, notifications: text } = useMessages()
  const { mutate, isPending, isError } = useDeleteNotification()

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.confirm.title}</AlertDialogTitle>
          <AlertDialogDescription>{text.confirm.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={isError ? common.errors.generic : undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{common.cancel}</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={isPending}
            onClick={() => {
              mutate(notificationId, { onSuccess: onDeleted })
            }}
          >
            {isPending ? common.deleting : common.delete}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
