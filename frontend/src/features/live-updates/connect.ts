import type { components } from '@/lib/api-types'

export type LiveConnection = components['schemas']['LiveConnection']

interface Handlers {
  /** `source` is the id of the tab that made the change, if it is known. */
  onChange: (source: string | null) => void
  /** Connected again after a break, so signals may have been missed. */
  onReconnect: () => void
}

const EVENT = 'changed'

/** Listen to the user's own topic. Returns the function that stops it. */
export function connectLiveUpdates(connection: LiveConnection, handlers: Handlers): () => void {
  let isStopped = false
  let disconnect: (() => void) | null = null

  // Loaded only when live updates are on, so the first page stays small.
  void import('@supabase/realtime-js')
    .then(({ RealtimeClient, REALTIME_SUBSCRIBE_STATES }) => {
      if (isStopped) return
      const endpoint = `${connection.project_url.replace(/^http/, 'ws')}/realtime/v1`
      const client = new RealtimeClient(endpoint, {
        params: { apikey: connection.publishable_key },
      })
      disconnect = () => void client.disconnect()
      let wasConnected = false
      client
        .channel(connection.topic)
        .on('broadcast', { event: EVENT }, (message) => {
          handlers.onChange(readSource(message))
        })
        .subscribe((status) => {
          if (status !== REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) return
          if (wasConnected) handlers.onReconnect()
          wasConnected = true
        })
    })
    // Without it the app still notices changes when it asks again.
    .catch((error: unknown) => {
      console.warn('Live updates are not available', error)
    })

  return () => {
    isStopped = true
    disconnect?.()
  }
}

function readSource(message: unknown): string | null {
  if (typeof message !== 'object' || message === null || !('payload' in message)) return null
  const { payload } = message
  if (typeof payload !== 'object' || payload === null || !('source' in payload)) return null
  return typeof payload.source === 'string' ? payload.source : null
}
