import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { RecurringPayment } from '@/features/recurring/api'
import { errorResult, healthy, mockApi, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import type { Notification } from './api'

const PAYMENT_ID = '00000000-0000-4000-8000-000000000101'
// formatMoney puts a non-breaking space after the currency; role names are not normalised.
const UPDATE_BUTTON = /^Update to TRY\s299\.99$/
const PAYMENT = '/api/v1/recurring/{payment_id}'

const netflix: RecurringPayment = {
  id: PAYMENT_ID,
  name: 'Netflix',
  type: 'expense',
  account_id: '00000000-0000-4000-8000-000000000201',
  category_id: '00000000-0000-4000-8000-000000000301',
  amount_minor: 25_999,
  currency: 'TRY',
  payee: 'Netflix',
  frequency: 'monthly',
  interval: 1,
  start_date: '2026-01-01',
  end_date: null,
  next_due_date: '2027-01-01',
  last_payment: null,
  is_subscription: true,
  catalogue_service_id: 'netflix',
  catalogue_plan_id: 'basic',
  auto_post: true,
  status: 'active',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const priceChanged: Notification = {
  id: 'price',
  kind: 'price_changed',
  budget_id: null,
  household_id: null,
  actor_name: null,
  recurring_payment_id: PAYMENT_ID,
  subject: 'Netflix',
  amount_minor: 25_999,
  limit_minor: 29_999,
  currency: 'TRY',
  event_date: '2026-12-12',
  read_at: '2026-12-12T15:00:00Z',
  created_at: '2026-12-12T13:40:00Z',
}

function mockPrice(payment: RecurringPayment | null, notification = priceChanged) {
  let stored = payment
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/notifications/unread-count': okResult({ unread_count: 0 }),
      '/api/v1/notifications/{notification_id}': okResult(notification),
      [PAYMENT]: () =>
        stored ? okResult(stored) : errorResult(404, 'RECURRING_PAYMENT_NOT_FOUND'),
    },
    patch: {
      [PAYMENT]: (init) => {
        const { body } = init as { body: { amount_minor: number } }
        stored = { ...netflix, amount_minor: body.amount_minor }
        return okResult(stored)
      },
    },
  })
}

describe('price change notification', () => {
  it('says what changed, with a button for the price it shows', async () => {
    mockPrice(netflix)
    renderApp('/notifications/price')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Check the price: Netflix' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'The listed price is TRY 299.99, but you pay TRY 259.99. Payments you already made stay as they are.',
      ),
    ).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: UPDATE_BUTTON })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to subscriptions' })).toBeInTheDocument()
  })

  it('updates only the recurring payment, to the price shown, after the click', async () => {
    const { patchSpy } = mockPrice(netflix)
    const user = userEvent.setup()
    renderApp('/notifications/price')

    await user.click(await screen.findByRole('button', { name: UPDATE_BUTTON }))

    expect(patchSpy).toHaveBeenCalledOnce()
    expect(patchSpy).toHaveBeenCalledWith('/api/v1/recurring/{payment_id}', {
      params: { path: { payment_id: PAYMENT_ID } },
      body: { amount_minor: 29_999 },
    })
    expect(
      await screen.findByText('The amount is now TRY 299.99 for payments from now on.'),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Since then you have changed the amount to TRY 299.99.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: /Update to/ })).not.toBeInTheDocument()
  })

  it('has no button when the payment already has the price', async () => {
    mockPrice({ ...netflix, amount_minor: 29_999 })
    renderApp('/notifications/price')

    expect(
      await screen.findByText('Since then you have changed the amount to TRY 299.99.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: /Update to/ })).not.toBeInTheDocument()
  })

  it.each(['paused', 'ended'] as const)('has no button when the payment is %s', async (status) => {
    mockPrice({ ...netflix, status })
    renderApp('/notifications/price')

    await screen.findByRole('heading', { level: 1, name: 'Check the price: Netflix' })
    await screen.findByRole('link', { name: 'Go to subscriptions' })
    expect(screen.queryByRole('button', { name: /Update to/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/you have changed the amount/)).not.toBeInTheDocument()
  })

  it('has no button when the payment is deleted', async () => {
    mockPrice(netflix, { ...priceChanged, recurring_payment_id: null })
    renderApp('/notifications/price')

    await screen.findByRole('heading', { level: 1, name: 'Check the price: Netflix' })
    expect(screen.queryByRole('button', { name: /Update to/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Go to subscriptions' })).not.toBeInTheDocument()
  })

  it('shows an error and keeps the button when the update fails', async () => {
    const { patchSpy } = mockPrice(netflix)
    patchSpy.mockResolvedValue(errorResult(409, 'RECURRING_PAYMENT_NOT_ACTIVE') as never)
    const user = userEvent.setup()
    renderApp('/notifications/price')

    await user.click(await screen.findByRole('button', { name: UPDATE_BUTTON }))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: UPDATE_BUTTON })).toBeEnabled()
  })
})
