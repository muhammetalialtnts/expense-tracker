import { useMemo } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatIsoDate } from '@/lib/dates'

import { type RecurringPayment, UPCOMING_DAYS, useUpcomingPayments } from '../api'
import { UpcomingPayments } from './upcoming-payments'
import { useMessages } from '@/i18n/language-context'

const LOADING_ROW_COUNT = 3

interface UpcomingSectionProps {
  /** The user's payments, to know which can be marked as paid from here. */
  payments: readonly RecurringPayment[]
  onPay: (paymentId: string) => void
  className?: string
}

/** "Next 30 days": its own query, with loading, error and empty states. */
export function UpcomingSection({ payments, onPay, className }: UpcomingSectionProps) {
  const { common, recurring } = useMessages()
  const text = recurring.upcoming
  const upcoming = useUpcomingPayments()
  const payableIds = useMemo(
    () => new Set(payments.filter((payment) => payment.status === 'active').map(({ id }) => id)),
    [payments],
  )

  const renderContent = () => {
    if (upcoming.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button variant="outline" onClick={() => void upcoming.refetch()}>
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (upcoming.isPending) {
      return (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label={text.loading}>
          {Array.from({ length: LOADING_ROW_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-8" />
          ))}
        </div>
      )
    }
    return <UpcomingPayments upcoming={upcoming.data} payableIds={payableIds} onPay={onPay} />
  }

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>
          <h2>{text.title(UPCOMING_DAYS)}</h2>
        </CardTitle>
        <CardDescription>
          {upcoming.data
            ? text.range(
                formatIsoDate(upcoming.data.start_date),
                formatIsoDate(upcoming.data.end_date),
              )
            : text.description}
        </CardDescription>
      </CardHeader>
      <CardContent>{renderContent()}</CardContent>
    </Card>
  )
}
