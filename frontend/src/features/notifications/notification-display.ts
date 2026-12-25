import {
  CalendarClock,
  ChartPie,
  CircleCheck,
  HandCoins,
  type LucideIcon,
  PiggyBank,
  RefreshCw,
  Tag,
  TrendingDown,
  UserPlus,
  Users,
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
  price_changed: Tag,
  household_payment_received: HandCoins,
  household_payment_sent: HandCoins,
  household_expense_shared: Users,
  household_member_joined: UserPlus,
  product_price_dropped: TrendingDown,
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
  const { kind } = notification
  // Only someone joining a household has no amount, and its text doesn't use one.
  const amountMinor = notification.amount_minor ?? 0
  const money = (minor: number) =>
    notification.currency ? formatMoney(minor, notification.currency) : ''
  const subject = notification.subject ?? ''
  const person = notification.actor_name ?? ''
  const amount = money(amountMinor)
  // Budgets have a limit; a price change has the new price in its place, a shared expense its total
  // and a cheaper product the price before.
  const limitMinor = notification.limit_minor ?? amountMinor
  const limit = money(limitMinor)
  const month = formatMonth(monthOfDate(notification.event_date))
  const date = formatIsoDate(notification.event_date)

  switch (kind) {
    case 'budget_almost_used':
      return { title: titles[kind](subject), body: bodies[kind](amount, limit, month) }
    case 'budget_limit_reached':
      return { title: titles[kind](subject), body: bodies[kind](limit, month) }
    case 'budget_exceeded': {
      const over = money(amountMinor - limitMinor)
      return { title: titles[kind](subject), body: bodies[kind](amount, limit, month, over) }
    }
    case 'payment_due':
    case 'payment_posted':
      return { title: titles[kind](subject), body: bodies[kind](amount, date) }
    case 'price_changed':
    case 'product_price_dropped':
      return { title: titles[kind](subject), body: bodies[kind](amount, limit) }
    case 'subscription_summary':
      return { title: titles[kind](month), body: bodies[kind](amount, month) }
    case 'subscription_renewal':
      return { title: titles[kind](subject), body: bodies[kind](subject, amount, date) }
    case 'household_payment_received':
    case 'household_payment_sent':
      return { title: titles[kind](person, amount), body: bodies[kind](date) }
    case 'household_expense_shared':
      return { title: titles[kind](person, subject), body: bodies[kind](amount, limit, date) }
    case 'household_member_joined':
      return { title: titles[kind](person), body: bodies[kind](subject) }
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
  const { kind, household_id: householdId } = notification
  if (householdId) return { to: `/households/${householdId}`, label: links.household }
  if (kind === 'product_price_dropped') return { to: '/products', label: links.products }
  const isAboutExistingSubscription =
    (kind === 'subscription_renewal' || kind === 'price_changed') &&
    notification.recurring_payment_id !== null
  if (kind === 'subscription_summary' || isAboutExistingSubscription) {
    return { to: '/subscriptions', label: links.subscriptions }
  }
  if (notification.budget_id) {
    const month = monthOfDate(notification.event_date)
    return { to: `/budgets?${MONTH_PARAM}=${month}`, label: links.budget }
  }
  if (notification.recurring_payment_id) return { to: '/recurring', label: links.recurring }
  return null
}
