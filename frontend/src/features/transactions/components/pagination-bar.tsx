import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useMessages } from '@/i18n/language-context'

interface PaginationBarProps {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}

/** "26–50 of 132" with previous/next buttons. */
export function PaginationBar({ page, pageSize, total, onPageChange }: PaginationBarProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1
  const last = Math.min(page * pageSize, total)
  const { pagination } = useMessages().transactions

  return (
    <nav aria-label={pagination.label} className="flex items-center justify-between gap-4">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {pagination.range(first, last, total)}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => {
            onPageChange(page - 1)
          }}
        >
          <ChevronLeft aria-hidden />
          {pagination.previous}
        </Button>
        <span className="text-sm">{pagination.page(page, pageCount)}</span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= pageCount}
          onClick={() => {
            onPageChange(page + 1)
          }}
        >
          {pagination.next}
          <ChevronRight aria-hidden />
        </Button>
      </div>
    </nav>
  )
}
