import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { callsTo, errorResult, healthy, mockApi, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const stamp = { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }
const bank = {
  id: id(1),
  name: 'Bank',
  type: 'bank',
  currency: 'EUR',
  opening_balance_minor: 0,
  current_balance_minor: 0,
  is_archived: false,
  ...stamp,
}
const dollars = { ...bank, id: id(2), name: 'Dollars', currency: 'USD' }
const food = {
  id: id(10),
  name: 'Food',
  kind: 'expense',
  color: '#f97316',
  icon: 'utensils',
  parent_id: null,
  ...stamp,
}
const suggestion = {
  type: 'expense',
  amount_minor: 45_000,
  currency: 'EUR',
  occurred_on: '2026-03-02',
  payee: 'market',
  note: null,
  category_id: food.id,
  account_id: null,
}

const URL = '/api/v1/entry-suggestions/text'
const TRANSACTIONS_URL = '/api/v1/transactions'
const LABEL = 'Add with a sentence'
const page = (data: unknown[]) =>
  okResult({ data, meta: { page: 1, page_size: 25, total: data.length } })

async function openPage({ isAiOn = true, answer = okResult(suggestion) } = {}) {
  const spies = mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/accounts': page([bank, dollars]),
      '/api/v1/categories': page([food]),
      '/api/v1/tags': page([]),
      '/api/v1/households': page([]),
      '/api/v1/ai/status': okResult({
        is_available: true,
        is_enabled: isAiOn,
        used_today: 0,
        daily_limit: 50,
      }),
      [TRANSACTIONS_URL]: page([]),
    },
    post: { [URL]: answer },
  })
  renderApp('/transactions')
  await screen.findByRole('button', { name: 'New transaction' })
  return { ...spies, user: userEvent.setup() }
}

describe('quick entry', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('opens the form filled in and saves nothing by itself', async () => {
    const { postSpy, user } = await openPage()

    await user.type(await screen.findByLabelText(LABEL), '450 market{Enter}')

    const dialog = await screen.findByRole('dialog', { name: 'New transaction' })
    expect(within(dialog).getByLabelText('Amount (EUR)')).toHaveValue('450.00')
    expect(within(dialog).getByLabelText('Payee (optional)')).toHaveValue('market')
    expect(within(dialog).getByText(/Filled in from your sentence/)).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(URL, { body: { text: '450 market', language: 'en' } })
    expect(callsTo(postSpy, TRANSACTIONS_URL)).toHaveLength(0)
  })

  it('starts with an account in the currency of the sentence', async () => {
    const { user } = await openPage({ answer: okResult({ ...suggestion, currency: 'USD' }) })

    await user.type(await screen.findByLabelText(LABEL), '450 dollars{Enter}')

    const dialog = await screen.findByRole('dialog', { name: 'New transaction' })
    expect(within(dialog).getByLabelText('Amount (USD)')).toHaveValue('450.00')
  })

  it('says why the amount is empty when no account has the currency', async () => {
    const { user } = await openPage({ answer: okResult({ ...suggestion, currency: 'GBP' }) })

    await user.type(await screen.findByLabelText(LABEL), '450 pounds{Enter}')

    const dialog = await screen.findByRole('dialog', { name: 'New transaction' })
    expect(within(dialog).getByText(/The amount is in GBP/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Amount (EUR)')).toHaveValue('')
  })

  it('keeps the sentence when it is no expense or income', async () => {
    const { user } = await openPage({ answer: errorResult(422, 'NOT_AN_ENTRY') })
    const field = await screen.findByLabelText(LABEL)

    await user.type(field, 'hello{Enter}')

    expect(await screen.findByText(/This is not an expense or income/)).toBeInTheDocument()
    expect(field).toHaveValue('hello')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('is hidden while AI is off', async () => {
    const { getSpy } = await openPage({ isAiOn: false })

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/api/v1/ai/status')
    })
    expect(screen.queryByLabelText(LABEL)).not.toBeInTheDocument()
  })
})
