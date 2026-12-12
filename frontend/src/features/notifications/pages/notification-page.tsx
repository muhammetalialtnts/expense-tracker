import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { CardError, CardLoading } from '@/features/dashboard/components/dashboard-card'
import { useMessages } from '@/i18n/language-context'
import { ApiError } from '@/lib/api-client'
import { formatTimestamp } from '@/lib/dates'

import { type Notification, useMarkNotificationRead, useNotification } from '../api'
import { DeleteNotificationDialog } from '../components/delete-notification-dialog'
import { PriceUpdate } from '../components/price-update'
import { describeNotification, NOTIFICATION_ICONS, notificationLink } from '../notification-display'

/** One notification, opened from the bell. Opening it marks it as read. */
export function NotificationPage() {
  const { notificationId = '' } = useParams()
  const { page: text } = useMessages().notifications
  const { user } = useAuth()
  const { data, error, refetch } = useNotification(notificationId)

  if (data && user) {
    // The key closes the dialog when another notification is opened from the bell.
    return <NotificationDetail key={data.id} notification={data} timeZone={user.timezone} />
  }
  if (error instanceof ApiError && error.isClientError) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>{text.goneTitle}</EmptyTitle>
          <EmptyDescription>{text.goneDescription}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  if (error) return <CardError message={text.loadFailed} onRetry={() => void refetch()} />
  return <CardLoading label={text.loading} rows={1} className="h-40" />
}

interface NotificationDetailProps {
  notification: Notification
  timeZone: string
}

function NotificationDetail({ notification, timeZone }: NotificationDetailProps) {
  const { notifications: text } = useMessages()
  const navigate = useNavigate()
  const [isDeleting, setIsDeleting] = useState(false)
  const { mutate: markRead } = useMarkNotificationRead()
  const { id } = notification
  const isUnread = notification.read_at === null

  useEffect(() => {
    if (isUnread) markRead(id)
  }, [id, isUnread, markRead])

  const { title, body } = describeNotification(notification, text)
  const link = notificationLink(notification, text)
  const Icon = NOTIFICATION_ICONS[notification.kind]

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardContent className="flex gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-xl font-semibold tracking-tight break-words">{title}</h1>
          <p className="text-sm text-muted-foreground">
            {formatTimestamp(notification.created_at, timeZone)}
          </p>
          <p>{body}</p>
          {notification.kind === 'price_changed' && notification.recurring_payment_id ? (
            <PriceUpdate notification={notification} />
          ) : null}
        </div>
      </CardContent>
      <CardFooter className="flex flex-wrap justify-between gap-2">
        {link ? (
          <Button asChild>
            <Link to={link.to}>{link.label}</Link>
          </Button>
        ) : null}
        <Button
          variant="destructive"
          className="ml-auto"
          onClick={() => {
            setIsDeleting(true)
          }}
        >
          <Trash2 aria-hidden />
          {text.page.delete}
        </Button>
      </CardFooter>
      {isDeleting ? (
        <DeleteNotificationDialog
          notificationId={id}
          onOpenChange={setIsDeleting}
          onDeleted={() => {
            toast.success(text.page.deletedToast)
            void navigate('/')
          }}
        />
      ) : null}
    </Card>
  )
}
