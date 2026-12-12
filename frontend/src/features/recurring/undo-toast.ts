import { toast } from 'sonner'

import { currentMessages } from '@/i18n/current'
import { formatIsoDate } from '@/lib/dates'

import type { RecurringPayment } from './api'

/** Says when the undone payment is due again, and whether automatic posting was turned off. */
export function showUndoneToast(undone: RecurringPayment, hadAutoPost: boolean) {
  const text = currentMessages().recurring.undo
  const details: string[] = []
  if (undone.next_due_date) details.push(text.dueAgain(formatIsoDate(undone.next_due_date)))
  if (hadAutoPost && !undone.auto_post) details.push(text.autoPostOff)
  toast.success(text.toast(undone.name), { description: details.join(' ') })
}
