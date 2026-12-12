import { Link } from 'react-router'

import { useMessages } from '@/i18n/language-context'
import { formatTimestamp } from '@/lib/dates'
import { cn } from '@/lib/utils'

import type { Notification } from '../api'
import { describeNotification, NOTIFICATION_ICONS, notificationPath } from '../notification-display'

interface NotificationItemProps {
  notification: Notification
  timeZone: string
  onOpen: () => void
}

/** One row of the bell's list. Read ones look faded. */
export function NotificationItem({ notification, timeZone, onOpen }: NotificationItemProps) {
  const { notifications: text } = useMessages()
  const { title, body } = describeNotification(notification, text)
  const Icon = NOTIFICATION_ICONS[notification.kind]
  const isUnread = notification.read_at === null

  return (
    <Link
      to={notificationPath(notification.id)}
      onClick={onOpen}
      className={cn(
        'flex gap-3 px-3 py-3 outline-none hover:bg-accent focus-visible:bg-accent',
        !isUnread && 'text-muted-foreground',
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn('break-words', isUnread && 'font-medium')}>{title}</span>
        <span className="line-clamp-2 text-muted-foreground">{body}</span>
        <span className="text-xs text-muted-foreground">
          {formatTimestamp(notification.created_at, timeZone)}
        </span>
      </span>
      {isUnread ? (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-red-600">
          <span className="sr-only">{text.unread}</span>
        </span>
      ) : null}
    </Link>
  )
}
