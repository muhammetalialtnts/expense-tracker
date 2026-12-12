import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useMessages } from '@/i18n/language-context'

import { type Receipt, useReceiptFile } from '../api'
import { formatFileSize, isImageType } from '../receipt-files'
import { useObjectUrl } from '../use-object-url'

interface ReceiptViewerDialogProps {
  receipt: Receipt
  onOpenChange: (open: boolean) => void
}

/** Shows a receipt: pictures right here, PDFs through a link to the downloaded file. The file is
 * fetched with the session cookie and shown from a temporary URL that is released on close. */
export function ReceiptViewerDialog({ receipt, onOpenChange }: ReceiptViewerDialogProps) {
  const text = useMessages().receipts
  const file = useReceiptFile(receipt)
  const url = useObjectUrl(file.data)

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="truncate">{receipt.file_name}</DialogTitle>
          <DialogDescription>{formatFileSize(receipt.size_bytes)}</DialogDescription>
        </DialogHeader>
        {file.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {text.viewer.loadFailed}
          </p>
        ) : url === undefined ? (
          <Skeleton className="h-48" role="status" aria-label={text.viewer.loading} />
        ) : isImageType(receipt.content_type) ? (
          <img src={url} alt={receipt.file_name} className="mx-auto max-h-[60vh] object-contain" />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <a href={url} target="_blank" rel="noopener noreferrer">
                {text.viewer.openPdf}
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href={url} download={receipt.file_name}>
                {text.viewer.download}
              </a>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
