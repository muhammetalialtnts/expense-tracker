import { screen, waitFor } from '@testing-library/react'

import { CLIENT_ID } from '@/lib/client-id'
import { healthy, mockApi, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import { connectLiveUpdates } from './connect'

vi.mock('./connect', () => ({ connectLiveUpdates: vi.fn() }))

const LIVE = '/api/v1/live-updates'
const COUNT = '/api/v1/notifications/unread-count'
const connection = {
  project_url: 'https://project.example.com',
  publishable_key: 'publishable',
  topic: 'user-topic',
}
const connect = vi.mocked(connectLiveUpdates)

function openApp(live: typeof connection | null) {
  let unread = 0
  mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      [LIVE]: okResult({ connection: live }),
      [COUNT]: () => okResult({ unread_count: unread }),
    },
  })
  const rendered = renderApp('/settings')
  return {
    ...rendered,
    setUnread: (count: number) => {
      unread = count
    },
  }
}

const handlers = () => {
  const call = connect.mock.lastCall
  if (!call) throw new Error('Not connected')
  return call[1]
}

describe('live updates', () => {
  const disconnect = vi.fn()

  beforeEach(() => {
    connect.mockReset().mockReturnValue(disconnect)
    disconnect.mockReset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows a new notification as soon as something changes elsewhere', async () => {
    const { setUnread } = openApp(connection)
    await screen.findByRole('button', { name: 'Notifications' })
    await waitFor(() => {
      expect(connect).toHaveBeenCalledWith(connection, expect.anything())
    })

    setUnread(1)
    handlers().onChange('another-tab')

    expect(
      await screen.findByRole('button', { name: 'Notifications, 1 unread' }),
    ).toBeInTheDocument()
  })

  it('catches up after the connection was lost', async () => {
    const { setUnread } = openApp(connection)
    await waitFor(() => {
      expect(connect).toHaveBeenCalled()
    })

    setUnread(2)
    handlers().onReconnect()

    expect(
      await screen.findByRole('button', { name: 'Notifications, 2 unread' }),
    ).toBeInTheDocument()
  })

  it('ignores the signal about its own change', async () => {
    const { queryClient } = openApp(connection)
    await waitFor(() => {
      expect(connect).toHaveBeenCalled()
    })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    handlers().onChange(CLIENT_ID)
    await new Promise((resolve) => setTimeout(resolve, 400))

    expect(invalidate).not.toHaveBeenCalled()
  })

  it('does not connect when the server has it turned off, and stops when the app closes', async () => {
    const { getByRole, unmount } = openApp(null)
    await waitFor(() => {
      expect(getByRole('button', { name: 'Notifications' })).toBeInTheDocument()
    })
    expect(connect).not.toHaveBeenCalled()
    unmount()

    const second = openApp(connection)
    await waitFor(() => {
      expect(connect).toHaveBeenCalled()
    })
    second.unmount()
    expect(disconnect).toHaveBeenCalled()
  })
})
