import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import { getCategoryLabels } from '@/features/transactions/transaction-display'
import { useMessages } from '@/i18n/language-context'

import {
  type LastPayment,
  type RecurringPayment,
  usePauseRecurringPayment,
  useResumeRecurringPayment,
} from '../api'
import { recurringErrorMessage } from '../recurring-errors'
import { DeleteRecurringDialog } from './delete-recurring-dialog'
import { PayRecurringDialog } from './pay-recurring-dialog'
import { RecurringFormDialog } from './recurring-form-dialog'
import { RecurringPaymentRow } from './recurring-payment-row'
import { UndoRecurringDialog } from './undo-recurring-dialog'

type DialogState =
  | { mode: 'closed' }
  | { mode: 'edit'; payment: RecurringPayment }
  | { mode: 'pay'; payment: RecurringPayment }
  | { mode: 'undo'; payment: RecurringPayment; lastPayment: LastPayment }
  | { mode: 'delete'; payment: RecurringPayment }

const CLOSED: DialogState = { mode: 'closed' }

interface RecurringPaymentListProps {
  payments: readonly RecurringPayment[]
  /** Archived ones too: payments may still use them. */
  accounts: readonly Account[]
  categories: readonly Category[]
  /** Today in the user's time zone. */
  today: string
  /** Names the list for assistive technology. */
  label: string
  /** An extra line under a payment's amount. */
  getNote?: (payment: RecurringPayment) => string | undefined
}

/** Payments with their row menus, and the dialogs those menus open. */
export function RecurringPaymentList({
  payments,
  accounts,
  categories,
  today,
  label,
  getNote,
}: RecurringPaymentListProps) {
  const text = useMessages().recurring
  const pause = usePauseRecurringPayment()
  const resume = useResumeRecurringPayment()
  const [dialog, setDialog] = useState<DialogState>(CLOSED)
  const accountNames = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.name])),
    [accounts],
  )
  const categoryLabels = useMemo(() => getCategoryLabels(categories), [categories])

  const changeStatus = (payment: RecurringPayment, action: 'pause' | 'resume') => {
    const mutation = action === 'pause' ? pause : resume
    mutation.mutate(payment.id, {
      onSuccess: () => {
        toast.success((action === 'pause' ? text.pausedToast : text.resumedToast)(payment.name))
      },
      onError: (error) => {
        toast.error(recurringErrorMessage(error))
      },
    })
  }
  const busyId = pause.isPending ? pause.variables : resume.isPending ? resume.variables : null

  return (
    <>
      <ul className="divide-y" aria-label={label}>
        {payments.map((payment) => (
          <RecurringPaymentRow
            key={payment.id}
            payment={payment}
            accountName={accountNames.get(payment.account_id) ?? text.unknown}
            categoryLabel={categoryLabels.get(payment.category_id) ?? text.unknown}
            note={getNote?.(payment)}
            isBusy={busyId === payment.id}
            onPay={(target) => {
              setDialog({ mode: 'pay', payment: target })
            }}
            onUndo={(target) => {
              if (target.last_payment) {
                setDialog({ mode: 'undo', payment: target, lastPayment: target.last_payment })
              }
            }}
            onEdit={(target) => {
              setDialog({ mode: 'edit', payment: target })
            }}
            onPause={(target) => {
              changeStatus(target, 'pause')
            }}
            onResume={(target) => {
              changeStatus(target, 'resume')
            }}
            onDelete={(target) => {
              setDialog({ mode: 'delete', payment: target })
            }}
          />
        ))}
      </ul>
      <RowDialog
        dialog={dialog}
        accounts={accounts}
        categories={categories}
        today={today}
        onClose={() => {
          setDialog(CLOSED)
        }}
      />
    </>
  )
}

interface RowDialogProps {
  dialog: DialogState
  accounts: readonly Account[]
  categories: readonly Category[]
  today: string
  onClose: () => void
}

function RowDialog({ dialog, accounts, categories, today, onClose }: RowDialogProps) {
  if (dialog.mode === 'closed') return null
  const { payment } = dialog
  const onOpenChange = (open: boolean) => {
    if (!open) onClose()
  }
  switch (dialog.mode) {
    case 'edit':
      return (
        <RecurringFormDialog
          key={payment.id}
          payment={payment}
          accounts={accounts}
          categories={categories}
          today={today}
          onOpenChange={onOpenChange}
        />
      )
    case 'pay':
      return (
        <PayRecurringDialog
          key={payment.id}
          payment={payment}
          today={today}
          onOpenChange={onOpenChange}
        />
      )
    case 'undo':
      return (
        <UndoRecurringDialog
          key={payment.id}
          payment={payment}
          lastPayment={dialog.lastPayment}
          onOpenChange={onOpenChange}
        />
      )
    case 'delete':
      return (
        <DeleteRecurringDialog key={payment.id} payment={payment} onOpenChange={onOpenChange} />
      )
  }
}
