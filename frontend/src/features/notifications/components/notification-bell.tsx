import { Bell } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useMessages } from '@/i18n/language-context'

import { useRefreshNotificationsAfterChanges, useUnreadCount } from '../api'
import { NotificationPanel } from './notification-panel'

const MAX_SHOWN_COUNT = 99

/** Header bell with the number of unread notifications; opens the list in a small box. */
export function NotificationBell() {
  const { notifications: text } = useMessages()
  const [isOpen, setIsOpen] = useState(false)
  const { data: unread = 0, refetch: refetchUnread } = useUnreadCount()
  useRefreshNotificationsAfterChanges()

  return (
    <Popover
      open={isOpen}
      onOpenChange={(next) => {
        setIsOpen(next)
        // The list is loaded afresh when it opens, so keep the number in step with it.
        if (next) void refetchUnread()
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={text.bell(unread)}>
          <Bell aria-hidden />
          {unread > 0 ? (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[0.625rem] leading-none font-medium text-white tabular-nums"
            >
              {unread > MAX_SHOWN_COUNT ? `${String(MAX_SHOWN_COUNT)}+` : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={8}
        aria-label={text.title}
        className="w-96 max-w-[calc(100vw-1rem)] gap-0 p-0"
      >
        <NotificationPanel
          hasUnread={unread > 0}
          onOpenNotification={() => {
            setIsOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
