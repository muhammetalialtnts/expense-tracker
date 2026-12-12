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
import { ApiError } from '@/lib/api-client'

import { type Tag, useDeleteTag } from '../api'
import { useMessages } from '@/i18n/language-context'

interface DeleteTagDialogProps {
  tag: Tag
  onOpenChange: (open: boolean) => void
}

/** Confirms deleting a tag; says plainly that its transactions are kept. */
export function DeleteTagDialog({ tag, onOpenChange }: DeleteTagDialogProps) {
  const { common, tags: text } = useMessages()
  const deleteTag = useDeleteTag()
  const [error, setError] = useState<string | null>(null)

  const onDelete = async () => {
    setError(null)
    try {
      await deleteTag.mutateAsync(tag.id)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : common.errors.generic)
      return
    }
    toast.success(text.manage.deletedToast)
    onOpenChange(false)
  }

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!deleteTag.isPending) onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.manage.deleteTitle}</AlertDialogTitle>
          <AlertDialogDescription>{text.manage.deleteDescription(tag.name)}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteTag.isPending}>{common.cancel}</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={deleteTag.isPending}
            onClick={() => void onDelete()}
          >
            {deleteTag.isPending ? common.deleting : common.delete}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
