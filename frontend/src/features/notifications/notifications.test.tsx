import { QueryClient } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { errorResult, healthy, mockApi, noContentResult, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import { type Notification, notificationsQueryKey } from './api'

const LIST = '/api/v1/notifications'
const COUNT = '/api/v1/notifications/unread-count'
const ONE = '/api/v1/notifications/{notification_id}'
const READ_ONE = '/api/v1/notifications/{notification_id}/read'
const READ_ALL = '/api/v1/notifications/read-all'
const READ_AT = '2026-12-12T15:00:00Z'

function makeNotification(id: string, overrides: Partial<Notification>): Notification {
  return {
    id,
    kind: 'payment_due',
    budget_id: null,
    household_id: null,
    actor_name: null,
    recurring_payment_id: 'payment',
    subject: 'Netflix',
    amount_minor: 38_999,
    limit_minor: null,
    currency: 'TRY',
    event_date: '2026-12-12',
    read_at: null,
    created_at: '2026-12-12T13:40:00Z',
    ...overrides,
  }
}

const exceeded = makeNotification('exceeded', {
  kind: 'budget_exceeded',
  budget_id: 'budget',
  recurring_payment_id: null,
  subject: 'Shopping',
  amount_minor: 105_000,
  limit_minor: 100_000,
  event_date: '2026-12-01',
})
const due = makeNotification('due', {})
const summary = makeNotification('summary', {
  kind: 'subscription_summary',
  recurring_payment_id: null,
  subject: null,
  event_date: '2026-11-01',
  read_at: READ_AT,
})

/** An API that remembers what was read and deleted. */
function mockNotifications(initial: Notification[]) {
  let stored = initial
  const idOf = (init: unknown) =>
    (init as { params: { path: { notification_id: string } } }).params.path.notification_id
  const markRead = (matches: (item: Notification) => boolean) => {
    stored = stored.map((item) =>
      matches(item) ? { ...item, read_at: item.read_at ?? READ_AT } : item,
    )
  }
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      [LIST]: (init) => {
        const { page, page_size } = (init as { params: { query: Record<string, number> } }).params
          .query as { page: number; page_size: number }
        const data = stored.slice((page - 1) * page_size, page * page_size)
        return okResult({ data, meta: { page, page_size, total: stored.length } })
      },
      [COUNT]: () =>
        okResult({ unread_count: stored.filter((item) => item.read_at === null).length }),
      [ONE]: (init) => {
        const found = stored.find((item) => item.id === idOf(init))
        return found ? okResult(found) : errorResult(404, 'NOTIFICATION_NOT_FOUND')
      },
    },
    post: {
      [READ_ONE]: (init) => {
        markRead((item) => item.id === idOf(init))
        return okResult(stored.find((item) => item.id === idOf(init)))
      },
      [READ_ALL]: () => {
        markRead(() => true)
        return noContentResult()
      },
    },
    delete: {
      [ONE]: (init) => {
        stored = stored.filter((item) => item.id !== idOf(init))
        return noContentResult()
      },
    },
  })
}

const findBell = (name: string | RegExp) => screen.findByRole('button', { name })

async function openBell(name: string) {
  const user = userEvent.setup()
  const rendered = renderApp('/settings')
  await user.click(await findBell(name))
  return { user, ...rendered, box: await screen.findByRole('dialog', { name: 'Notifications' }) }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('notification bell', () => {
  it('shows how many are unread and lists them in words', async () => {
    mockNotifications([exceeded, due, summary])
    const { box } = await openBell('Notifications, 2 unread')

    const items = await within(box).findAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Budget exceeded: Shopping')
    expect(items[0]).toHaveTextContent('That is TRY 50.00 over your TRY 1,000.00 limit.')
    expect(items[0]).toHaveTextContent('Unread')
    expect(items[1]).toHaveTextContent('Payment due: Netflix')
    expect(items[2]).toHaveTextContent('Your subscriptions in November 2026')
    expect(items[2]).not.toHaveTextContent('Unread')
  })

  it('tells what others did in a household', async () => {
    const news = (id: string, overrides: Partial<Notification>) =>
      makeNotification(id, {
        recurring_payment_id: null,
        household_id: 'flat',
        actor_name: 'Kerem',
        subject: 'Our flat',
        amount_minor: 25_000,
        ...overrides,
      })
    mockNotifications([
      news('received', { kind: 'household_payment_received' }),
      news('sent', { kind: 'household_payment_sent' }),
      news('shared', {
        kind: 'household_expense_shared',
        subject: 'Groceries',
        limit_minor: 50_000,
      }),
      news('joined', { kind: 'household_member_joined', amount_minor: null, currency: null }),
    ])
    const { user, box } = await openBell('Notifications, 4 unread')

    const items = await within(box).findAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Kerem paid you TRY 250.00')
    expect(items[1]).toHaveTextContent('Kerem says you paid them TRY 250.00')
    expect(items[2]).toHaveTextContent('Kerem split an expense with you: Groceries')
    expect(items[2]).toHaveTextContent('Your share is TRY 250.00 of TRY 500.00')
    expect(items[3]).toHaveTextContent('Kerem joined your household')
    expect(items[3]).toHaveTextContent('in Our flat')

    await user.click(within(box).getByRole('link', { name: /Kerem paid you/ }))
    expect(await screen.findByRole('link', { name: 'Go to the household' })).toHaveAttribute(
      'href',
      '/households/flat',
    )
  })

  it('has no number and no "mark all" button when everything is read', async () => {
    mockNotifications([summary])
    const { box } = await openBell('Notifications')

    await within(box).findByRole('listitem')
    expect(within(box).queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument()
  })

  it('marks all as read', async () => {
    mockNotifications([exceeded, due])
    const { user, box } = await openBell('Notifications, 2 unread')

    await user.click(within(box).getByRole('button', { name: 'Mark all as read' }))

    await waitFor(() => {
      expect(within(box).queryByText('Unread')).not.toBeInTheDocument()
    })
    expect(within(box).getAllByRole('listitem')).toHaveLength(2)
    await user.keyboard('{Escape}')
    expect(await findBell('Notifications')).toBeInTheDocument()
  })

  it('shows older ones on request', async () => {
    mockNotifications(
      Array.from({ length: 25 }, (_, index) => makeNotification(`n${String(index)}`, {})),
    )
    const { user, box } = await openBell('Notifications, 25 unread')
    expect(await within(box).findAllByRole('listitem')).toHaveLength(20)

    await user.click(within(box).getByRole('button', { name: 'Show older' }))

    await waitFor(() => {
      expect(within(box).getAllByRole('listitem')).toHaveLength(25)
    })
    expect(within(box).queryByRole('button', { name: 'Show older' })).not.toBeInTheDocument()
  })

  it('says so when there are none, and when they cannot be loaded', async () => {
    mockNotifications([])
    const { box, unmount } = await openBell('Notifications')
    expect(await within(box).findByText(/No notifications yet/)).toBeInTheDocument()
    unmount()

    mockApi({ get: { '/api/v1/auth/me': okResult(testUser), '/api/v1/health': healthy() } })
    const failed = await openBell('Notifications')
    expect(
      await within(failed.box).findByText('Could not load your notifications.'),
    ).toBeInTheDocument()
  })

  it('refreshes after a change elsewhere in the app', async () => {
    mockNotifications([due])
    const { queryClient } = renderApp('/settings')
    await findBell('Notifications, 1 unread')
    const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries')

    await queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: () => Promise.resolve() })
      .execute(undefined)

    expect(invalidate).toHaveBeenCalledWith({ queryKey: notificationsQueryKey })
  })
})

describe('notification page', () => {
  it('opens from the bell, marks it as read and links to the budget', async () => {
    mockNotifications([exceeded, due])
    const { user, router, box } = await openBell('Notifications, 2 unread')

    await user.click(await within(box).findByRole('link', { name: /Budget exceeded/ }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Budget exceeded: Shopping' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/notifications/exceeded')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await findBell('Notifications, 1 unread')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to the budget' })).toHaveAttribute(
      'href',
      '/budgets?month=2026-12',
    )
  })

  it('tells what renews, when and for how much, and links to subscriptions', async () => {
    mockNotifications([
      makeNotification('renewal', {
        kind: 'subscription_renewal',
        event_date: '2026-12-15',
      }),
    ])
    renderApp('/notifications/renewal')

    await screen.findByRole('heading', { level: 1, name: 'Renews soon: Netflix' })
    expect(screen.getByText(/Netflix renews on .*15.* and costs TRY 389.99\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to subscriptions' })).toHaveAttribute(
      'href',
      '/subscriptions',
    )
  })

  it('tells which product got cheaper and links to product prices', async () => {
    const dropped = makeNotification('dropped', {
      kind: 'product_price_dropped',
      recurring_payment_id: null,
      subject: 'Headphones',
      amount_minor: 80_000,
      limit_minor: 100_000,
    })
    mockNotifications([dropped])
    renderApp('/notifications/dropped')

    expect(await screen.findByRole('heading', { name: /Cheaper now: Headphones/ })).toBeVisible()
    expect(screen.getByText(/went down from TRY\s1,000\.00 to TRY\s800\.00/)).toBeVisible()
    expect(screen.getByRole('link', { name: 'Go to product prices' })).toHaveAttribute(
      'href',
      '/products',
    )
  })

  it('does not link a renewal to a subscription that was deleted', async () => {
    mockNotifications([
      makeNotification('renewal', { kind: 'subscription_renewal', recurring_payment_id: null }),
    ])
    renderApp('/notifications/renewal')

    await screen.findByRole('heading', { level: 1, name: 'Renews soon: Netflix' })
    expect(screen.queryByRole('link', { name: 'Go to subscriptions' })).not.toBeInTheDocument()
  })

  it('does not link to a payment that was deleted', async () => {
    mockNotifications([makeNotification('old', { recurring_payment_id: null })])
    renderApp('/notifications/old')

    await screen.findByRole('heading', { level: 1, name: 'Payment due: Netflix' })
    expect(screen.queryByRole('link', { name: 'Go to recurring payments' })).not.toBeInTheDocument()
  })

  it('deletes only after confirming', async () => {
    const { deleteSpy } = mockNotifications([due])
    const user = userEvent.setup()
    const { router } = renderApp('/notifications/due')

    await user.click(await screen.findByRole('button', { name: 'Delete notification' }))
    let dialog = await screen.findByRole('alertdialog', { name: 'Are you sure?' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(deleteSpy).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Delete notification' }))
    dialog = await screen.findByRole('alertdialog', { name: 'Are you sure?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Notification deleted.')).toBeInTheDocument()
    expect(deleteSpy).toHaveBeenCalledOnce()
    expect(router.state.location.pathname).toBe('/')
  })

  it('says so when the notification no longer exists', async () => {
    mockNotifications([])
    renderApp('/notifications/gone')

    expect(await screen.findByText('Notification not found')).toBeInTheDocument()
  })
})
