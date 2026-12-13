import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { AppProviders } from '@/app-providers'
import { errorResult, mockApi, okResult, type MockResult } from '@/test/api-mock'
import { createTestQueryClient } from '@/test/render'

import { SemanticSearchDialog } from './semantic-search-dialog'

const URL = '/api/v1/semantic-search'
const READINGS_URL = `${URL}/receipt-readings`
const transaction = {
  id: '00000000-0000-4000-8000-000000000100',
  type: 'expense',
  amount_minor: 4900,
  currency: 'EUR',
  occurred_on: '2026-03-02',
  payee: 'Tech shop',
  note: null,
  receipt_count: 1,
  tags: [],
}
const nothing = {
  transactions: [],
  help_articles: [],
  is_index_complete: true,
  unread_receipt_count: 0,
}

async function searchFor(answer: MockResult, readings?: MockResult) {
  const spies = mockApi({
    post: { [URL]: answer, ...(readings ? { [READINGS_URL]: readings } : {}) },
  })
  const onOpenTransaction = vi.fn()
  render(
    <AppProviders queryClient={createTestQueryClient()}>
      <SemanticSearchDialog onOpenChange={vi.fn()} onOpenTransaction={onOpenTransaction} />
    </AppProviders>,
  )
  await userEvent.type(screen.getByLabelText('What are you looking for?'), 'headphones{Enter}')
  return { ...spies, onOpenTransaction }
}

describe('search in your own words', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('says beforehand that the transactions are sent to Google', async () => {
    await searchFor(okResult(nothing))

    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(/sent to Google/)
    expect(await screen.findByText(/Nothing fits this search/)).toBeInTheDocument()
  })

  it('lists what was found and opens it', async () => {
    const { postSpy, onOpenTransaction } = await searchFor(
      okResult({ ...nothing, transactions: [transaction] }),
    )

    await userEvent.click(await screen.findByRole('button', { name: /^Open Tech shop/ }))

    expect(onOpenTransaction).toHaveBeenCalledWith(transaction)
    expect(postSpy).toHaveBeenCalledWith(URL, { body: { query: 'headphones', language: 'en' } })
  })

  it('shows help and says when not everything was searched', async () => {
    const help = [{ title: 'Set a budget', text: 'Open Budgets.' }]
    await searchFor(okResult({ ...nothing, help_articles: help, is_index_complete: false }))

    expect(await screen.findByText('Open Budgets.')).toBeInTheDocument()
    expect(screen.getByText(/not all were searched/)).toBeInTheDocument()
  })

  it('reads older receipts only when asked', async () => {
    const { postSpy } = await searchFor(
      okResult({ ...nothing, unread_receipt_count: 7 }),
      okResult({ read_count: 5, unread_receipt_count: 2 }),
    )
    const button = await screen.findByRole('button', { name: 'Read older receipts' })
    expect(postSpy).toHaveBeenCalledTimes(1)

    await userEvent.click(button)

    expect(await screen.findByText(/^Receipts read: 5/)).toBeInTheDocument()
    expect(screen.getByText(/can’t be searched yet: 2/)).toBeInTheDocument()
  })

  it('explains a used-up limit', async () => {
    await searchFor(errorResult(429, 'AI_LIMIT_REACHED'))

    expect(await screen.findByText(/used up today’s AI limit/)).toBeInTheDocument()
  })
})
