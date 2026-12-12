import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { useRecurringPayment, useUpdateRecurringPayment } from '@/features/recurring/api'
import { recurringErrorMessage } from '@/features/recurring/recurring-errors'
import { useMessages } from '@/i18n/language-context'
import { formatMoney } from '@/lib/money'

import type { Notification } from '../api'

interface PriceUpdateProps {
  notification: Notification
}

/**
 * Applies the price from the notification to the subscription, for payments from now on only.
 * Pressing the button is the user's confirmation. It is hidden unless the payment is still active
 * and pays something else; the amount is the one the notification shows.
 */
export function PriceUpdate({ notification }: PriceUpdateProps) {
  const { price: text } = useMessages().notifications
  const { data: payment } = useRecurringPayment(notification.recurring_payment_id)
  const { mutate, isPending, error } = useUpdateRecurringPayment()
  const priceMinor = notification.limit_minor

  if (!payment || priceMinor === null || payment.status !== 'active') return null
  const price = formatMoney(priceMinor, notification.currency)
  if (payment.amount_minor === priceMinor)
    return <p className="text-sm">{text.alreadyUpdated(price)}</p>

  return (
    <div className="flex flex-col gap-2">
      <FormError message={error ? recurringErrorMessage(error) : undefined} />
      <Button
        className="self-start"
        disabled={isPending}
        onClick={() => {
          mutate(
            { id: payment.id, body: { amount_minor: priceMinor } },
            {
              onSuccess: () => {
                toast.success(text.updatedToast(price))
              },
            },
          )
        }}
      >
        {text.update(price)}
      </Button>
    </div>
  )
}
