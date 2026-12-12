import {
  CalendarClock,
  ChartPie,
  CircleCheck,
  type LucideIcon,
  PiggyBank,
  RefreshCw,
} from 'lucide-react'

import { formatMonth, MONTH_PARAM, monthOfDate } from '@/features/budgets/budget-month'
import type { Messages } from '@/i18n/messages'
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import type { Notification, NotificationKind } from './api'

type NotificationMessages = Messages['notifications']

export const NOTIFICATION_ICONS: Record<NotificationKind, LucideIcon> = {
  budget_almost_used: PiggyBank,
  budget_limit_reached: PiggyBank,
  budget_exceeded: PiggyBank,
  payment_due: CalendarClock,
  payment_posted: CircleCheck,
  subscription_summary: ChartPie,
  subscription_renewal: RefreshCw,
}

export function notificationPath(id: string): string {
  return `/notifications/${id}`
}

interface NotificationText {
  title: string
  body: string
}

/** The API sends facts; this puts them into words in the interface language. */
export function describeNotification(
  notification: Notification,
  { titles, bodies }: NotificationMessages,
): NotificationText {
  const { kind, currency, amount_minor: amountMinor } = notification
  const subject = notification.subject ?? ''
  const amount = formatMoney(amountMinor, currency)
  // Only budgets have a limit.
  const limitMinor = notification.limit_minor ?? amountMinor
  const limit = formatMoney(limitMinor, currency)
  const month = formatMonth(monthOfDate(notification.event_date))
  const date = formatIsoDate(notification.event_date)

  switch (kind) {
    case 'budget_almost_used':
      return { title: titles[kind](subject), body: bodies[kind](amount, limit, month) }
    case 'budget_limit_reached':
      return { title: titles[kind](subject), body: bodies[kind](limit, month) }
    case 'budget_exceeded': {
      const over = formatMoney(amountMinor - limitMinor, currency)
      return { title: titles[kind](subject), body: bodies[kind](amount, limit, month, over) }
    }
    case 'payment_due':
    case 'payment_posted':
      return { title: titles[kind](subject), body: bodies[kind](amount, date) }
    case 'subscription_summary':
      return { title: titles[kind](month), body: bodies[kind](amount, month) }
    case 'subscription_renewal':
      return { title: titles[kind](subject), body: bodies[kind](subject, amount, date) }
  }
}

interface NotificationLink {
  to: string
  label: string
}

/** Where to go from the notification; `null` once its budget or payment is deleted. */
export function notificationLink(
  notification: Notification,
  { links }: NotificationMessages,
): NotificationLink | null {
  const isRenewalOfExistingPayment =
    notification.kind === 'subscription_renewal' && notification.recurring_payment_id !== null
  if (notification.kind === 'subscription_summary' || isRenewalOfExistingPayment) {
    return { to: '/subscriptions', label: links.subscriptions }
  }
  if (notification.budget_id) {
    const month = monthOfDate(notification.event_date)
    return { to: `/budgets?${MONTH_PARAM}=${month}`, label: links.budget }
  }
  if (notification.recurring_payment_id) return { to: '/recurring', label: links.recurring }
  return null
}
