import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Account } from '@/features/accounts/api'
import { todayInTimeZone } from '@/lib/dates'
import { errorResult, healthy, mockApi, type MockResult, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import type { Catalogue } from '../api'

const CREATE_URL = '/api/v1/subscriptions'
const CATALOGUE_URL = '/api/v1/subscriptions/catalogue'

function makeAccount(id: string, name: string, currency: string): Account {
  return {
    id,
    name,
    type: 'bank',
    currency,
    opening_balance_minor: 0,
    current_balance_minor: 0,
    is_archived: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }
}

const euro = makeAccount('acc-eur', 'Euro', 'EUR')
const card = makeAccount('acc-try', 'Card', 'TRY')

const catalogue: Catalogue = {
  currency: 'TRY',
  categories: [
    {
      key: 'streaming',
      name: { en: 'Streaming', tr: 'Dizi ve film' },
      color: '#ef4444',
      icon: 'tv',
    },
    {
      key: 'other',
      name: { en: 'Subscriptions', tr: 'Abonelikler' },
      color: '#ec4899',
      icon: 'repeat',
    },
  ],
  services: [
    {
      id: 'disney-plus',
      name: 'Disney+',
      category: 'streaming',
      color: '#113ccf',
      prices_checked_on: '2026-12-12',
      plans: [
        {
          id: 'with-ads',
          name: { en: 'With ads', tr: 'Reklamlı' },
          amount_minor: 24_990,
          frequency: 'monthly',
          interval: 1,
        },
        {
          id: 'ad-free-yearly',
          name: { en: 'Ad-free, yearly', tr: 'Reklamsız, yıllık' },
          amount_minor: 449_900,
          frequency: 'yearly',
          interval: 1,
        },
      ],
    },
    {
      id: 'amazon-prime',
      name: 'Amazon Prime',
      category: 'streaming',
      color: '#00688d',
      prices_checked_on: '2026-12-12',
      plans: [
        {
          id: 'monthly',
          name: { en: 'Monthly', tr: 'Aylık' },
          amount_minor: null,
          frequency: 'monthly',
          interval: 1,
        },
      ],
    },
  ],
}

function page(data: readonly unknown[]) {
  return okResult({ data, meta: { page: 1, page_size: 100, total: data.length } })
}

async function openDialog({
  accounts = [euro, card],
  catalogueResult = okResult(catalogue),
  createResult = okResult({}, 201),
}: {
  accounts?: Account[]
  catalogueResult?: MockResult
  createResult?: MockResult
} = {}) {
  const { postSpy } = mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/accounts': page(accounts),
      '/api/v1/categories': page([]),
      '/api/v1/recurring': page([]),
      '/api/v1/recurring/upcoming': okResult({
        start_date: '2026-12-12',
        end_date: '2027-01-10',
        occurrences: [],
        totals: [],
      }),
      [CATALOGUE_URL]: catalogueResult,
    },
    post: { [CREATE_URL]: createResult },
  })
  const user = userEvent.setup()
  renderApp('/recurring')
  await screen.findByText('No recurring payments yet')
  await user.click(screen.getByRole('button', { name: 'Add subscription' }))
  const dialog = await screen.findByRole('dialog')
  const submit = () => user.click(within(dialog).getByRole('button', { name: 'Add subscription' }))
  return { user, dialog, postSpy, submit }
}

describe('adding a subscription', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('adds a catalogue plan with its suggested price', async () => {
    const { user, dialog, postSpy, submit } = await openDialog()

    const group = await within(dialog).findByRole('region', { name: 'Streaming' })
    await user.click(within(group).getByRole('button', { name: 'Disney+' }))
    expect(dialog).toHaveTextContent('Its payments go to the Streaming category.')
    // The account in the catalogue's currency is chosen, so the price fits it.
    const amount = within(dialog).getByLabelText('Amount (TRY)')
    expect(amount).toHaveValue('249.90')
    expect(amount).toHaveAccessibleDescription(/^Price on Dec 12, 2026/)

    await user.click(within(dialog).getByRole('combobox', { name: 'Plan' }))
    await user.click(await screen.findByRole('option', { name: /^Ad-free, yearly · .*4,499\.00/ }))
    expect(amount).toHaveValue('4499.00')
    expect(within(dialog).getByLabelText('Payment date')).toHaveAccessibleDescription(/^Every year/)
    await submit()

    expect(await screen.findByText('Disney+ Ad-free, yearly added.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(CREATE_URL, {
      body: {
        name: 'Disney+ Ad-free, yearly',
        service_id: 'disney-plus',
        plan_id: 'ad-free-yearly',
        language: 'en',
        account_id: card.id,
        amount_minor: 449_900,
        frequency: 'yearly',
        interval: 1,
        start_date: todayInTimeZone(testUser.timezone),
        auto_post: true,
      },
    })
  })

  it('asks for the price when it is unknown', async () => {
    const { user, dialog, postSpy, submit } = await openDialog()

    await user.click(await within(dialog).findByRole('button', { name: 'Amazon Prime' }))
    const amount = within(dialog).getByLabelText('Amount (TRY)')
    expect(amount).toHaveValue('')
    expect(amount).toHaveAccessibleDescription(/couldn’t confirm/)
    await submit()

    expect(await within(dialog).findByText(/Enter an amount above zero/)).toBeInTheDocument()
    expect(postSpy).not.toHaveBeenCalled()
  })

  it('clears the price for an account in another currency', async () => {
    const { user, dialog } = await openDialog()
    await user.click(await within(dialog).findByRole('button', { name: 'Disney+' }))

    await user.click(within(dialog).getByRole('combobox', { name: 'Account' }))
    await user.click(await screen.findByRole('option', { name: 'Euro (EUR)' }))

    const amount = within(dialog).getByLabelText('Amount (EUR)')
    expect(amount).toHaveValue('')
    expect(amount).toHaveAccessibleDescription(/249\.90.*charged to this account/)
  })

  it('adds a service of the user’s own', async () => {
    const { user, dialog, postSpy, submit } = await openDialog()

    await user.click(await within(dialog).findByRole('button', { name: /^Another subscription/ }))
    await user.type(within(dialog).getByLabelText('Name'), 'Gym')
    await user.click(within(dialog).getByRole('combobox', { name: 'Frequency' }))
    await user.click(await screen.findByRole('option', { name: 'Yearly' }))
    await user.type(within(dialog).getByLabelText('Amount (TRY)'), '9000')
    await submit()

    expect(await screen.findByText('Gym added.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(CREATE_URL, {
      body: expect.objectContaining({
        name: 'Gym',
        category: 'other',
        amount_minor: 900_000,
        frequency: 'yearly',
      }) as unknown,
    })
  })

  it('goes back to the services', async () => {
    const { user, dialog } = await openDialog()
    await user.click(await within(dialog).findByRole('button', { name: 'Disney+' }))

    await user.click(within(dialog).getByRole('button', { name: 'Other services' }))

    expect(within(dialog).getByRole('button', { name: 'Amazon Prime' })).toBeInTheDocument()
  })

  it('keeps the form open when saving fails', async () => {
    const { user, dialog, submit } = await openDialog({ createResult: errorResult(500, 'BOOM') })
    await user.click(await within(dialog).findByRole('button', { name: 'Disney+' }))

    await submit()

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Something went wrong')
  })

  it('offers to retry when the services cannot be loaded', async () => {
    const { dialog } = await openDialog({ catalogueResult: errorResult(500, 'BOOM') })

    expect(await within(dialog).findByText('Could not load the services.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
