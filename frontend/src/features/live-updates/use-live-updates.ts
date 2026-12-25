import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { accountsQueryKey } from '@/features/accounts/api'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { budgetsQueryKey } from '@/features/budgets/api'
import { categoriesQueryKey } from '@/features/categories/api'
import { goalsQueryKey } from '@/features/goals/api'
import { householdsQueryKey, splitsQueryKey } from '@/features/households/query-keys'
import { notificationsQueryKey } from '@/features/notifications/api'
import { productsQueryKey } from '@/features/products/api'
import { receiptsQueryKey } from '@/features/receipts/api'
import { recurringQueryKey } from '@/features/recurring/query-key'
import { tagsQueryKey } from '@/features/tags/api'
import { transactionsQueryKey } from '@/features/transactions/api'
import { apiClient, unwrap } from '@/lib/api-client'
import { CLIENT_ID } from '@/lib/client-id'
import { statsQueryKey } from '@/lib/stats-query-key'

import { connectLiveUpdates } from './connect'

/**
 * Everything another device or a household member can change. Left out on purpose: AI answers
 * (asking again costs a use), invite previews (limited per person) and exchange rates.
 */
const LIVE_QUERY_KEYS = [
  notificationsQueryKey,
  householdsQueryKey,
  splitsQueryKey,
  budgetsQueryKey,
  transactionsQueryKey,
  accountsQueryKey,
  statsQueryKey,
  recurringQueryKey,
  goalsQueryKey,
  productsQueryKey,
  receiptsQueryKey,
  categoriesQueryKey,
  tagsQueryKey,
]

/** Several changes right after each other refresh the page once. */
const REFRESH_DELAY_MS = 300

/**
 * Refresh what is on screen as soon as something changes elsewhere. The signal carries no data:
 * the app asks the API again. Does nothing when the server has live updates turned off.
 */
export function useLiveUpdates() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { data: connection } = useQuery({
    // Per user: somebody else signing in on this device must not listen to the previous topic.
    queryKey: ['live-updates', user?.id],
    queryFn: () => unwrap(apiClient.GET('/api/v1/live-updates')),
    select: (data) => data.connection,
    enabled: user !== null,
    staleTime: Infinity,
  })

  useEffect(() => {
    if (!connection) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        for (const queryKey of LIVE_QUERY_KEYS) void queryClient.invalidateQueries({ queryKey })
      }, REFRESH_DELAY_MS)
    }
    const disconnect = connectLiveUpdates(connection, {
      onChange: (source) => {
        // This tab has already refreshed after its own change.
        if (source === null || source !== CLIENT_ID) refresh()
      },
      onReconnect: refresh,
    })
    return () => {
      clearTimeout(timer)
      disconnect()
    }
  }, [connection, queryClient])
}
