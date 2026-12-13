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

const READ_URL = '/api/v1/entry-suggestions/receipt'
const TRANSACTIONS_URL = '/api/v1/transactions'
const UPLOAD_URL = '/api/v1/transactions/{transaction_id}/receipts'

const suggestion = {
  type: 'expense',
  amount_minor: 4550,
  currency: 'EUR',
  occurred_on: '2026-03-02',
  payee: 'Migros',
  note: 'Bread and milk',
  category_id: food.id,
  account_id: bank.id,
}

const created = {
  id: id(100),
  type: 'expense',
  account_id: bank.id,
  to_account_id: null,
  category_id: food.id,
  amount_minor: 4550,
  currency: 'EUR',
  occurred_on: '2026-03-02',
  payee: 'Migros',
  note: null,
  recurring_payment_id: null,
  occurrence_date: null,
  tags: [],
  receipt_count: 0,
  ...stamp,
}

const page = (data: unknown[]) =>
  okResult({ data, meta: { page: 1, page_size: 25, total: data.length } })
const aiStatus = (isEnabled: boolean) =>
  okResult({ is_available: true, is_enabled: isEnabled, used_today: 0, daily_limit: 50 })

function mockApp({ isAiOn = true, read = okResult(suggestion), accounts = [bank, dollars] } = {}) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/accounts': page(accounts),
      '/api/v1/categories': page([food]),
      '/api/v1/tags': page([]),
      '/api/v1/ai/status': aiStatus(isAiOn),
      '/api/v1/households': page([]),
      [TRANSACTIONS_URL]: page([]),
    },
    post: {
      [READ_URL]: read,
      [TRANSACTIONS_URL]: okResult(created, 201),
      [UPLOAD_URL]: okResult({ id: id(200), transaction_id: created.id }, 201),
    },
  })
}

async function openNewTransaction() {
  const user = userEvent.setup()
  renderApp('/transactions')
  await screen.findByRole('heading', { level: 1, name: 'Transactions' })
  await user.click(await screen.findByRole('button', { name: 'New transaction' }))
  const dialog = await screen.findByRole('dialog', { name: 'New transaction' })
  return { user, dialog }
}

const receiptFile = () => new File(['x'], 'shop.jpg', { type: 'image/jpeg' })

describe('fill in from receipt', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('is hidden while AI is off', async () => {
    mockApp({ isAiOn: false })
    const { dialog } = await openNewTransaction()

    expect(within(dialog).queryByRole('button', { name: 'Fill in from receipt' })).toBeNull()
  })

  it('fills in the form, asks to check it, and attaches the file when saving', async () => {
    const { postSpy } = mockApp()
    const { user, dialog } = await openNewTransaction()
    await within(dialog).findByRole('button', { name: 'Fill in from receipt' })
    const file = receiptFile()

    await user.upload(within(dialog).getByLabelText('Choose a receipt to read'), file)

    expect(await within(dialog).findByText(/check every value/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Amount (EUR)')).toHaveValue('45.50')
    expect(within(dialog).getByLabelText('Payee (optional)')).toHaveValue('Migros')
    expect(within(dialog).getByLabelText('Note (optional)')).toHaveValue('Bread and milk')
    expect(within(dialog).getByRole('combobox', { name: 'Category' })).toHaveTextContent('Food')
    expect(within(dialog).getByText('shop.jpg will be attached when you save.')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))

    await waitFor(() => {
      expect(callsTo(postSpy, UPLOAD_URL)).toHaveLength(1)
    })
    const init = callsTo(postSpy, UPLOAD_URL)[0]?.[1]
    expect(init).toMatchObject({ params: { path: { transaction_id: created.id } } })
    expect((init as { bodySerializer: () => unknown }).bodySerializer()).toBe(file)
  })

  it('keeps what was typed before reading', async () => {
    mockApp()
    const { user, dialog } = await openNewTransaction()
    await user.type(await within(dialog).findByLabelText('Payee (optional)'), 'My shop')

    await user.upload(within(dialog).getByLabelText('Choose a receipt to read'), receiptFile())

    await within(dialog).findByText(/check every value/)
    expect(within(dialog).getByLabelText('Payee (optional)')).toHaveValue('My shop')
    expect(within(dialog).getByLabelText('Note (optional)')).toHaveValue('Bread and milk')
  })

  it('does not fill the amount when the receipt is in another currency, and says why', async () => {
    mockApp({ read: okResult({ ...suggestion, currency: 'TRY', account_id: null }) })
    const { user, dialog } = await openNewTransaction()

    await user.upload(
      await within(dialog).findByLabelText('Choose a receipt to read'),
      receiptFile(),
    )

    expect(await within(dialog).findByText(/The receipt is in TRY/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Amount (EUR)')).toHaveValue('')
    expect(within(dialog).getByLabelText('Payee (optional)')).toHaveValue('Migros')
  })

  it('uses the account the receipt pointed to, with its currency', async () => {
    mockApp({ read: okResult({ ...suggestion, currency: 'USD', account_id: dollars.id }) })
    const { user, dialog } = await openNewTransaction()

    await user.upload(
      await within(dialog).findByLabelText('Choose a receipt to read'),
      receiptFile(),
    )

    expect(await within(dialog).findByLabelText('Amount (USD)')).toHaveValue('45.50')
  })

  it('says when nothing could be read', async () => {
    mockApp({
      read: okResult({
        ...suggestion,
        type: null,
        amount_minor: null,
        currency: null,
        occurred_on: null,
        payee: null,
        note: null,
        category_id: null,
        account_id: null,
      }),
    })
    const { user, dialog } = await openNewTransaction()

    await user.upload(
      await within(dialog).findByLabelText('Choose a receipt to read'),
      receiptFile(),
    )

    expect(await within(dialog).findByText(/Nothing could be read/)).toBeInTheDocument()
  })

  it('explains a picture that is not a receipt and leaves the form alone', async () => {
    mockApp({ read: errorResult(422, 'NOT_A_RECEIPT') })
    const { user, dialog } = await openNewTransaction()

    await user.upload(
      await within(dialog).findByLabelText('Choose a receipt to read'),
      receiptFile(),
    )

    expect(await screen.findByText(/does not look like a receipt/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Payee (optional)')).toHaveValue('')
    expect(within(dialog).queryByText(/will be attached/)).toBeNull()
  })

  it('tells the person when the daily limit is used up', async () => {
    mockApp({ read: errorResult(429, 'AI_LIMIT_REACHED') })
    const { user, dialog } = await openNewTransaction()

    await user.upload(
      await within(dialog).findByLabelText('Choose a receipt to read'),
      receiptFile(),
    )

    expect(await screen.findByText(/used up today’s AI limit/)).toBeInTheDocument()
  })

  it('refuses a file of the wrong type before sending it', async () => {
    const { postSpy } = mockApp()
    const { dialog } = await openNewTransaction()
    const user = userEvent.setup({ applyAccept: false })

    await user.upload(
      await within(dialog).findByLabelText('Choose a receipt to read'),
      new File(['x'], 'notes.txt', { type: 'text/plain' }),
    )

    expect(await screen.findByText(/is not a JPG, PNG, WebP or PDF file/)).toBeInTheDocument()
    expect(postSpy).not.toHaveBeenCalledWith(READ_URL, expect.anything())
  })

  it('keeps what is typed while the receipt is being read', async () => {
    const { postSpy } = mockApp()
    let finish: () => void = () => undefined
    const reading = new Promise<void>((resolve) => {
      finish = resolve
    })
    const answer = postSpy.getMockImplementation()
    postSpy.mockImplementation((async (...args: Parameters<typeof postSpy>) => {
      await reading
      return (await answer?.(...args)) as unknown
    }) as typeof postSpy)
    const { user, dialog } = await openNewTransaction()
    await user.upload(within(dialog).getByLabelText('Choose a receipt to read'), receiptFile())

    const payee = within(dialog).getByLabelText(/payee/i)
    await user.type(payee, 'My shop')
    finish()

    expect(await within(dialog).findByText(/Filled in from the receipt/)).toBeInTheDocument()
    expect(payee).toHaveValue('My shop')
    expect(within(dialog).getByLabelText(/amount/i)).toHaveValue('45.50')
  })
})
