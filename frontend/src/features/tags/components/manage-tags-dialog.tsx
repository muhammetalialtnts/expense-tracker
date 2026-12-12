import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'

import { type Tag, useTags } from '../api'
import { DeleteTagDialog } from './delete-tag-dialog'
import { TagRenameForm } from './tag-rename-form'
import { useMessages } from '@/i18n/language-context'

interface ManageTagsDialogProps {
  onOpenChange: (open: boolean) => void
}

/** Rename and delete the user's tags. Tags are created where they are used, in the transaction form. */
export function ManageTagsDialog({ onOpenChange }: ManageTagsDialogProps) {
  const { common, tags: text } = useMessages()
  const tags = useTags()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Tag | null>(null)

  const renderList = () => {
    if (tags.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button
            variant="outline"
            onClick={() => {
              void tags.refetch()
            }}
          >
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (tags.isPending) {
      return (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label={text.manage.loading}>
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      )
    }
    if (tags.data.length === 0) {
      return <p className="text-sm text-muted-foreground">{text.manage.empty}</p>
    }
    return (
      <ul className="flex max-h-80 flex-col divide-y overflow-y-auto">
        {tags.data.map((tag) => (
          <li key={tag.id} aria-label={tag.name} className="py-2">
            {editingId === tag.id ? (
              <TagRenameForm
                tag={tag}
                onDone={() => {
                  setEditingId(null)
                }}
              />
            ) : (
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={text.manage.rename(tag.name)}
                  onClick={() => {
                    setEditingId(tag.id)
                  }}
                >
                  <Pencil aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={text.manage.delete(tag.name)}
                  onClick={() => {
                    setDeleting(tag)
                  }}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <>
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{text.manage.title}</DialogTitle>
            <DialogDescription>{text.manage.description}</DialogDescription>
          </DialogHeader>
          {renderList()}
        </DialogContent>
      </Dialog>
      {deleting ? (
        <DeleteTagDialog
          key={deleting.id}
          tag={deleting}
          onOpenChange={(open) => {
            if (!open) setDeleting(null)
          }}
        />
      ) : null}
    </>
  )
}
