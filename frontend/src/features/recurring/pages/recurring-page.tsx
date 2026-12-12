import { Plus, Repeat } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccounts } from '@/features/accounts/api'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useCategories } from '@/features/categories/api'
import { SubscriptionDialog } from '@/features/subscriptions/components/subscription-dialog'
import { getCategoryLabels } from '@/features/transactions/transaction-display'
import { todayInTimeZone } from '@/lib/dates'

import {
  type LastPayment,
  type RecurringPayment,
  usePauseRecurringPayment,
  useRecurringPayments,
  useResumeRecurringPayment,
} from '../api'
import { DeleteRecurringDialog } from '../components/delete-recurring-dialog'
import { PayRecurringDialog } from '../components/pay-recurring-dialog'
import { RecurringFormDialog } from '../components/recurring-form-dialog'
import { RecurringPaymentRow } from '../components/recurring-payment-row'
import { UndoRecurringDialog } from '../components/undo-recurring-dialog'
import { UpcomingSection } from '../components/upcoming-section'
import { recurringErrorMessage } from '../recurring-errors'
import { useMessages } from '@/i18n/language-context'

const LOADING_ROW_COUNT = 4
/** Archived accounts' names are still needed for payments that use them. */
const INCLUDE_ARCHIVED = true

type DialogState =
  | { mode: 'closed' }
  | { mode: 'create' }
  | { mode: 'subscribe' }
  | { mode: 'edit'; payment: RecurringPayment }
  | { mode: 'pay'; payment: RecurringPayment }
  | { mode: 'undo'; payment: RecurringPayment; lastPayment: LastPayment }
  | { mode: 'delete'; payment: RecurringPayment }

const CLOSED: DialogState = { mode: 'closed' }

export function RecurringPage() {
  const { common, recurring: text, subscriptions } = useMessages()
  const { user } = useAuth()
  const payments = useRecurringPayments()
  const accounts = useAccounts(INCLUDE_ARCHIVED)
  const categories = useCategories()
  const pause = usePauseRecurringPayment()
  const resume = useResumeRecurringPayment()
  const [dialog, setDialog] = useState<DialogState>(CLOSED)
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(CLOSED)
  }

  const paymentList = useMemo(() => payments.data ?? [], [payments.data])
  const accountList = useMemo(() => accounts.data?.data ?? [], [accounts.data])
  const categoryList = useMemo(() => categories.data ?? [], [categories.data])
  const accountNames = useMemo(
    () => new Map(accountList.map((account) => [account.id, account.name])),
    [accountList],
  )
  const categoryLabels = useMemo(() => getCategoryLabels(categoryList), [categoryList])
  const hasActiveAccount = accountList.some((account) => !account.is_archived)
  const today = user ? todayInTimeZone(user.timezone) : ''

  const isLoading = payments.isPending || accounts.isPending || categories.isPending
  const isError = payments.isError || accounts.isError || categories.isError
  const retry = () => {
    void payments.refetch()
    void accounts.refetch()
    void categories.refetch()
  }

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
  const openPay = (paymentId: string) => {
    const payment = paymentList.find((candidate) => candidate.id === paymentId)
    if (payment) setDialog({ mode: 'pay', payment })
  }

  const renderList = () => {
    if (isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button variant="outline" onClick={retry}>
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (isLoading) {
      return (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label={text.loading}>
          {Array.from({ length: LOADING_ROW_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-12" />
          ))}
        </div>
      )
    }
    if (paymentList.length === 0) {
      return (
        <EmptyState
          hasAccount={hasActiveAccount}
          onAdd={() => {
            setDialog({ mode: 'create' })
          }}
        />
      )
    }
    return (
      <ul className="divide-y" aria-label={text.listLabel}>
        {paymentList.map((payment) => (
          <RecurringPaymentRow
            key={payment.id}
            payment={payment}
            accountName={accountNames.get(payment.account_id) ?? text.unknown}
            categoryLabel={categoryLabels.get(payment.category_id) ?? text.unknown}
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
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{text.title}</h1>
          <p className="text-muted-foreground">{text.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={isLoading || !hasActiveAccount}
            onClick={() => {
              setDialog({ mode: 'create' })
            }}
          >
            <Plus aria-hidden />
            {text.newPayment}
          </Button>
          <Button
            disabled={isLoading || !hasActiveAccount}
            onClick={() => {
              setDialog({ mode: 'subscribe' })
            }}
          >
            <Plus aria-hidden />
            {subscriptions.add}
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle>
              <h2>{text.allPayments}</h2>
            </CardTitle>
            <CardDescription>{text.allPaymentsHint}</CardDescription>
          </CardHeader>
          <CardContent>{renderList()}</CardContent>
        </Card>
        <UpcomingSection className="xl:col-span-2" payments={paymentList} onPay={openPay} />
      </div>

      {dialog.mode === 'subscribe' ? (
        <SubscriptionDialog accounts={accountList} today={today} onOpenChange={closeDialog} />
      ) : null}
      {dialog.mode === 'create' || dialog.mode === 'edit' ? (
        <RecurringFormDialog
          key={dialog.mode === 'edit' ? dialog.payment.id : 'new'}
          payment={dialog.mode === 'edit' ? dialog.payment : null}
          accounts={accountList}
          categories={categoryList}
          today={today}
          onOpenChange={closeDialog}
        />
      ) : null}
      {dialog.mode === 'pay' ? (
        <PayRecurringDialog
          key={dialog.payment.id}
          payment={dialog.payment}
          today={today}
          onOpenChange={closeDialog}
        />
      ) : null}
      {dialog.mode === 'undo' ? (
        <UndoRecurringDialog
          key={dialog.payment.id}
          payment={dialog.payment}
          lastPayment={dialog.lastPayment}
          onOpenChange={closeDialog}
        />
      ) : null}
      {dialog.mode === 'delete' ? (
        <DeleteRecurringDialog
          key={dialog.payment.id}
          payment={dialog.payment}
          onOpenChange={closeDialog}
        />
      ) : null}
    </div>
  )
}

interface EmptyStateProps {
  hasAccount: boolean
  onAdd: () => void
}

function EmptyState({ hasAccount, onAdd }: EmptyStateProps) {
  const { empty } = useMessages().recurring
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Repeat aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{empty.title}</EmptyTitle>
        <EmptyDescription>{hasAccount ? empty.description : empty.needsAccount}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {hasAccount ? (
          <Button onClick={onAdd}>
            <Plus aria-hidden />
            {empty.addFirst}
          </Button>
        ) : (
          <Button asChild>
            <Link to="/accounts">{empty.goToAccounts}</Link>
          </Button>
        )}
      </EmptyContent>
    </Empty>
  )
}
