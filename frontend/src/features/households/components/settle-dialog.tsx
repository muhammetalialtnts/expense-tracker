import { useMessages } from '@/i18n/language-context'
import { formatMoney } from '@/lib/money'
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
import { useState } from 'react'
import { Link } from 'react-router'

import type { Payment } from '../settle-form'
import { usePaymentOptions } from '../use-payment-options'
import { SettleForm } from './settle-form'

interface SettleDialogProps {
  householdId: string
  payment: Payment
  /** A payment that is already recorded: only the person's own account is still missing. */
  settlementId?: string
  /** The signed-in person is who paid (otherwise they received the money). */
  isPaying: boolean
  fromName: string
  toName: string
  /** Today in the user's time zone. */
  today: string
  onOpenChange: (open: boolean) => void
}

/**
 * Record a payment between two members in the person's own account, or add one the other person
 * recorded. The other person's accounts never change from here.
 */
export function SettleDialog({
  householdId,
  payment,
  settlementId,
  isPaying,
  fromName,
  toName,
  today,
  onOpenChange,
}: SettleDialogProps) {
  const { common, households } = useMessages()
  const text = households.settle
  const options = usePaymentOptions(payment.currency)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const isRecorded = settlementId !== undefined
  const recordNotice = isPaying ? text.payingNotice : text.receivingNotice
  const addNotice = isPaying ? text.addPayingNotice : text.addReceivingNotice

  const renderContent = () => {
    if (options.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.optionsFailed} />
          <Button variant="outline" onClick={options.retry}>
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (options.isPending) return <Skeleton className="h-40" aria-busy="true" />
    if (options.accountOptions.length === 0) {
      return (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm">{text.noAccount(payment.currency)}</p>
          <Button asChild>
            <Link to="/accounts">{text.goToAccounts}</Link>
          </Button>
        </div>
      )
    }
    return (
      <SettleForm
        householdId={householdId}
        payment={payment}
        settlementId={settlementId}
        isPaying={isPaying}
        today={today}
        accountOptions={options.accountOptions}
        categoryOptions={options.categoryOptions}
        onSubmittingChange={setIsSubmitting}
        onDone={() => {
          onOpenChange(false)
        }}
      />
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!isSubmitting) onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isRecorded ? text.addTitle : text.title}</DialogTitle>
          <DialogDescription>
            {text.description(fromName, toName)}
            {isRecorded ? ` ${formatMoney(payment.amountMinor, payment.currency)}` : null}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{isRecorded ? addNotice : recordNotice}</p>
        {renderContent()}
      </DialogContent>
    </Dialog>
  )
}
