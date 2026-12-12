import { FileText, ImageIcon, Paperclip, Trash2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMessages } from '@/i18n/language-context'
import { currentMessages } from '@/i18n/current'

import { type Receipt, useReceipts, useUploadReceipt } from '../api'
import { receiptErrorMessage } from '../receipt-errors'
import {
  checkReceiptFile,
  formatFileSize,
  isImageType,
  MAX_RECEIPTS_PER_TRANSACTION,
  RECEIPT_ACCEPT,
  type ReceiptFileProblem,
} from '../receipt-files'
import { DeleteReceiptDialog } from './delete-receipt-dialog'
import { ReceiptViewerDialog } from './receipt-viewer-dialog'

interface ReceiptsSectionProps {
  /** The saved transaction the receipts belong to. */
  transactionId: string
}

function problemMessage(problem: ReceiptFileProblem, name: string): string {
  const { problems } = currentMessages().receipts
  if (problem === 'empty') return problems.empty(name)
  if (problem === 'too-large') return problems.tooLarge(name)
  return problems.wrongType(name)
}

/** The receipts of one saved transaction: list, add, view and delete. */
export function ReceiptsSection({ transactionId }: ReceiptsSectionProps) {
  const text = useMessages().receipts
  const receipts = useReceipts(transactionId)
  const upload = useUploadReceipt(transactionId)
  const inputRef = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const [viewing, setViewing] = useState<Receipt | null>(null)
  const [deleting, setDeleting] = useState<Receipt | null>(null)

  const count = receipts.data?.length ?? 0
  const isFull = count >= MAX_RECEIPTS_PER_TRANSACTION

  const addFiles = async (files: File[]) => {
    let room = MAX_RECEIPTS_PER_TRANSACTION - count
    let added = 0
    for (const file of files) {
      const problem = checkReceiptFile(file)
      if (problem) {
        toast.error(problemMessage(problem, file.name))
        continue
      }
      if (room <= 0) {
        toast.error(text.problems.tooMany(file.name))
        continue
      }
      try {
        await upload.mutateAsync({ transactionId, file })
        room -= 1
        added += 1
      } catch (error) {
        toast.error(text.problems.failed(file.name, receiptErrorMessage(error)))
      }
    }
    if (added > 0) toast.success(text.added(added))
  }

  return (
    <section aria-labelledby={`${hintId}-title`} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id={`${hintId}-title`} className="text-sm font-medium">
          {text.title}
        </h3>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={upload.isPending || isFull || receipts.isError}
          aria-describedby={hintId}
          onClick={() => inputRef.current?.click()}
        >
          <Paperclip aria-hidden />
          {upload.isPending ? text.adding : text.add}
        </Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={RECEIPT_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label={text.fileInputLabel}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            // Choosing the same file again must still fire a change event.
            event.target.value = ''
            void addFiles(files)
          }}
        />
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        {isFull ? text.limitReached : text.hint}
      </p>
      <ReceiptList
        receipts={receipts}
        onView={setViewing}
        onDelete={setDeleting}
        isUploading={upload.isPending}
      />
      {viewing ? (
        <ReceiptViewerDialog
          receipt={viewing}
          onOpenChange={(open) => {
            if (!open) setViewing(null)
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteReceiptDialog
          receipt={deleting}
          onOpenChange={(open) => {
            if (!open) setDeleting(null)
          }}
        />
      ) : null}
    </section>
  )
}

interface ReceiptListProps {
  receipts: ReturnType<typeof useReceipts>
  onView: (receipt: Receipt) => void
  onDelete: (receipt: Receipt) => void
  isUploading: boolean
}

function ReceiptList({ receipts, onView, onDelete, isUploading }: ReceiptListProps) {
  const text = useMessages().receipts
  if (receipts.isPending) {
    return <Skeleton className="h-9" role="status" aria-label={text.loading} />
  }
  if (receipts.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {text.loadFailed}
      </p>
    )
  }
  if (receipts.data.length === 0) {
    return isUploading ? null : <p className="text-sm text-muted-foreground">{text.empty}</p>
  }
  return (
    <ul className="flex flex-col divide-y rounded-md border">
      {receipts.data.map((receipt) => {
        const Icon = isImageType(receipt.content_type) ? ImageIcon : FileText
        return (
          <li key={receipt.id} className="flex items-center gap-2 px-2 py-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-w-0 flex-1 justify-start"
              aria-label={text.view(receipt.file_name)}
              onClick={() => {
                onView(receipt)
              }}
            >
              <Icon aria-hidden />
              <span className="truncate">{receipt.file_name}</span>
              <span className="ms-auto shrink-0 text-xs font-normal text-muted-foreground">
                {formatFileSize(receipt.size_bytes)}
              </span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={text.deleteLabel(receipt.file_name)}
              onClick={() => {
                onDelete(receipt)
              }}
            >
              <Trash2 aria-hidden />
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
