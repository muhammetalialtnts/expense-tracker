import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type Notification = components['schemas']['NotificationRead']
export type NotificationKind = components['schemas']['NotificationKind']

export const notificationsQueryKey = ['notifications'] as const

const NOTIFICATIONS_PAGE_SIZE = 20
/** Payments fall due, and the recurring job posts them, while the app is just open. */
const UNREAD_REFETCH_INTERVAL_MS = 60_000

export function useUnreadCount() {
  return useQuery({
    queryKey: [...notificationsQueryKey, 'unread-count'],
    queryFn: () => unwrap(apiClient.GET('/api/v1/notifications/unread-count')),
    select: (data) => data.unread_count,
    refetchInterval: UNREAD_REFETCH_INTERVAL_MS,
  })
}

/** Newest first, a page at a time. Always refreshed when the list is opened. */
export function useNotifications() {
  return useInfiniteQuery({
    queryKey: [...notificationsQueryKey, 'list'],
    queryFn: ({ pageParam }) =>
      unwrap(
        apiClient.GET('/api/v1/notifications', {
          params: { query: { page: pageParam, page_size: NOTIFICATIONS_PAGE_SIZE } },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) =>
      meta.page * meta.page_size < meta.total ? meta.page + 1 : undefined,
    staleTime: 0,
  })
}

export function useNotification(id: string) {
  return useQuery({
    queryKey: [...notificationsQueryKey, 'detail', id],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/notifications/{notification_id}', {
          params: { path: { notification_id: id } },
        }),
      ),
  })
}

/**
 * Refresh the notifications after every change made in the app: recording an expense can use up a
 * budget, and paying or adding a payment can make one due. This also covers the mutations below.
 */
export function useRefreshNotificationsAfterChanges() {
  const queryClient = useQueryClient()
  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type === 'updated' && event.action.type === 'success') {
          void queryClient.invalidateQueries({ queryKey: notificationsQueryKey })
        }
      }),
    [queryClient],
  )
}

export function useMarkNotificationRead() {
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        apiClient.POST('/api/v1/notifications/{notification_id}/read', {
          params: { path: { notification_id: id } },
        }),
      ),
  })
}

export function useMarkAllNotificationsRead() {
  return useMutation({
    mutationFn: () => unwrap(apiClient.POST('/api/v1/notifications/read-all')),
  })
}

export function useDeleteNotification() {
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        apiClient.DELETE('/api/v1/notifications/{notification_id}', {
          params: { path: { notification_id: id } },
        }),
      ),
  })
}
