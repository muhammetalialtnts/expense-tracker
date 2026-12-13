import {
  CircleCheck,
  EllipsisVertical,
  Pause,
  Pencil,
  Play,
  Trash2,
  Undo2,
  Zap,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatSignedAmount } from '@/features/transactions/transaction-display'
import { formatIsoDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

import type { RecurringPayment, RecurringStatus } from '../api'
import { formatFrequency } from '../recurring-display'
import { useMessages } from '@/i18n/language-context'

const STATUS_VARIANTS = {
  active: 'default',
  paused: 'secondary',
  ended: 'outline',
} as const satisfies Record<RecurringStatus, 'default' | 'secondary' | 'outline'>

export interface RecurringPaymentActions {
  onPay: (payment: RecurringPayment) => void
  onUndo: (payment: RecurringPayment) => void
  onEdit: (payment: RecurringPayment) => void
  onPause: (payment: RecurringPayment) => void
  onResume: (payment: RecurringPayment) => void
  onDelete: (payment: RecurringPayment) => void
}

interface RecurringPaymentRowProps extends RecurringPaymentActions {
  payment: RecurringPayment
  accountName: string
  categoryLabel: string
  /** An extra line under the amount. */
  note?: string
  /** A pause or resume for this payment is in flight. */
  isBusy: boolean
}

export function RecurringPaymentRow({
  payment,
  accountName,
  categoryLabel,
  note,
  isBusy,
  onPay,
  onUndo,
  onEdit,
  onPause,
  onResume,
  onDelete,
}: RecurringPaymentRowProps) {
  const { common, recurring: text } = useMessages()
  const { status } = payment
  return (
    <li aria-label={payment.name} className="flex items-center gap-3 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium">{payment.name}</span>
            <Badge variant={STATUS_VARIANTS[status]}>{text.statuses[status]}</Badge>
            {payment.auto_post ? (
              <Badge variant="outline" title={text.row.autoPostHint}>
                <Zap aria-hidden />
                {text.row.autoPost}
              </Badge>
            ) : null}
          </div>
          <p className="truncate text-sm text-muted-foreground">
            {formatFrequency(payment.frequency, payment.interval)} · {accountName} · {categoryLabel}
          </p>
        </div>
        <div className="sm:text-end">
          <div
            className={cn(
              'font-medium whitespace-nowrap tabular-nums',
              payment.type === 'income' && 'text-emerald-700 dark:text-emerald-400',
            )}
          >
            {formatSignedAmount(payment.amount_minor, payment.currency, payment.type)}
          </div>
          {note ? (
            <div className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">
              {note}
            </div>
          ) : null}
          <div className="text-sm whitespace-nowrap text-muted-foreground">
            {payment.next_due_date
              ? text.row.next(formatIsoDate(payment.next_due_date))
              : text.row.noMoreDueDates}
          </div>
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            disabled={isBusy}
            aria-label={common.actionsFor(payment.name)}
          >
            <EllipsisVertical aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto whitespace-nowrap">
          {status === 'active' ? (
            <DropdownMenuItem
              onSelect={() => {
                onPay(payment)
              }}
            >
              <CircleCheck aria-hidden />
              {text.row.markAsPaid}
            </DropdownMenuItem>
          ) : null}
          {payment.last_payment ? (
            <DropdownMenuItem
              onSelect={() => {
                onUndo(payment)
              }}
            >
              <Undo2 aria-hidden />
              {text.row.undoLast}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onSelect={() => {
              onEdit(payment)
            }}
          >
            <Pencil aria-hidden />
            {common.edit}
          </DropdownMenuItem>
          {status === 'active' ? (
            <DropdownMenuItem
              onSelect={() => {
                onPause(payment)
              }}
            >
              <Pause aria-hidden />
              {text.row.pause}
            </DropdownMenuItem>
          ) : null}
          {status === 'paused' ? (
            <DropdownMenuItem
              onSelect={() => {
                onResume(payment)
              }}
            >
              <Play aria-hidden />
              {text.row.resume}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              onDelete(payment)
            }}
          >
            <Trash2 aria-hidden />
            {common.delete}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
