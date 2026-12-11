import { CircleCheck, EllipsisVertical, Pause, Pencil, Play, Trash2, Zap } from 'lucide-react'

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
import { formatFrequency, STATUS_LABELS } from '../recurring-display'

const STATUS_VARIANTS = {
  active: 'default',
  paused: 'secondary',
  ended: 'outline',
} as const satisfies Record<RecurringStatus, 'default' | 'secondary' | 'outline'>

export interface RecurringPaymentActions {
  onPay: (payment: RecurringPayment) => void
  onEdit: (payment: RecurringPayment) => void
  onPause: (payment: RecurringPayment) => void
  onResume: (payment: RecurringPayment) => void
  onDelete: (payment: RecurringPayment) => void
}

interface RecurringPaymentRowProps extends RecurringPaymentActions {
  payment: RecurringPayment
  accountName: string
  categoryLabel: string
  /** A pause or resume for this payment is in flight. */
  isBusy: boolean
}

export function RecurringPaymentRow({
  payment,
  accountName,
  categoryLabel,
  isBusy,
  onPay,
  onEdit,
  onPause,
  onResume,
  onDelete,
}: RecurringPaymentRowProps) {
  const { status } = payment
  return (
    <li aria-label={payment.name} className="flex items-center gap-3 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium">{payment.name}</span>
            <Badge variant={STATUS_VARIANTS[status]}>{STATUS_LABELS[status]}</Badge>
            {payment.auto_post ? (
              <Badge variant="outline" title="Posted automatically on each due date">
                <Zap aria-hidden />
                Auto-post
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
              payment.type === 'income' && 'text-emerald-600 dark:text-emerald-400',
            )}
          >
            {formatSignedAmount(payment.amount_minor, payment.currency, payment.type)}
          </div>
          <div className="text-sm whitespace-nowrap text-muted-foreground">
            {payment.next_due_date
              ? `Next: ${formatIsoDate(payment.next_due_date)}`
              : 'No more due dates'}
          </div>
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            disabled={isBusy}
            aria-label={`Actions for ${payment.name}`}
          >
            <EllipsisVertical aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {status === 'active' ? (
            <DropdownMenuItem
              onSelect={() => {
                onPay(payment)
              }}
            >
              <CircleCheck aria-hidden />
              Mark as paid
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onSelect={() => {
              onEdit(payment)
            }}
          >
            <Pencil aria-hidden />
            Edit
          </DropdownMenuItem>
          {status === 'active' ? (
            <DropdownMenuItem
              onSelect={() => {
                onPause(payment)
              }}
            >
              <Pause aria-hidden />
              Pause
            </DropdownMenuItem>
          ) : null}
          {status === 'paused' ? (
            <DropdownMenuItem
              onSelect={() => {
                onResume(payment)
              }}
            >
              <Play aria-hidden />
              Resume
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
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
