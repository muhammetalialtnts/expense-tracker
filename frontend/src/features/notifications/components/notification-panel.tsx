import { CheckCheck } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { CardError, CardLoading } from '@/features/dashboard/components/dashboard-card'
import { useMessages } from '@/i18n/language-context'

import { useMarkAllNotificationsRead, useNotifications } from '../api'
import { NotificationItem } from './notification-item'

interface NotificationPanelProps {
  hasUnread: boolean
  onOpenNotification: () => void
}

export function NotificationPanel({ hasUnread, onOpenNotification }: NotificationPanelProps) {
  const { notifications: text } = useMessages()
  const markAllRead = useMarkAllNotificationsRead()

  return (
    <>
      <div className="flex min-h-12 items-center justify-between gap-2 border-b px-3 py-2">
        <h2 className="font-medium">{text.title}</h2>
        {hasUnread ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={markAllRead.isPending}
            onClick={() => {
              markAllRead.mutate(undefined, {
                onError: () => {
                  toast.error(text.markAllFailed)
                },
              })
            }}
          >
            <CheckCheck aria-hidden />
            {text.markAllRead}
          </Button>
        ) : null}
      </div>
      <div className="max-h-[min(28rem,70vh)] overflow-y-auto">
        <NotificationList onOpenNotification={onOpenNotification} />
      </div>
    </>
  )
}

function NotificationList({
  onOpenNotification,
}: Pick<NotificationPanelProps, 'onOpenNotification'>) {
  const { notifications: text } = useMessages()
  const { user } = useAuth()
  const { data, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useNotifications()

  if (!data || !user) {
    return (
      <div className="p-3">
        {isError ? (
          <CardError message={text.loadFailed} onRetry={() => void refetch()} />
        ) : (
          <CardLoading label={text.loading} className="h-14" />
        )}
      </div>
    )
  }

  const notifications = data.pages.flatMap((page) => page.data)
  if (notifications.length === 0) {
    return <p className="px-6 py-8 text-center text-muted-foreground">{text.empty}</p>
  }
  return (
    <>
      <ul aria-label={text.title} className="divide-y">
        {notifications.map((notification) => (
          <li key={notification.id}>
            <NotificationItem
              notification={notification}
              timeZone={user.timezone}
              onOpen={onOpenNotification}
            />
          </li>
        ))}
      </ul>
      {hasNextPage ? (
        <div className="border-t p-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {text.showOlder}
          </Button>
        </div>
      ) : null}
    </>
  )
}
