import { AppProviders } from '@/app-providers'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { errorResult, mockApi, okResult, type MockResult } from '@/test/api-mock'
import { createTestQueryClient } from '@/test/render'

import { MonthlySummaryCard } from './monthly-summary-card'

const URL = '/api/v1/assistant/monthly-summaries'
const written = {
  month: '2026-01',
  language: 'en',
  text: 'You spent less this month.',
  created_at: '2026-01-15T12:00:00Z',
}

function renderCard(stored: MockResult, answer?: MockResult) {
  const spies = mockApi({ get: { [URL]: stored }, post: answer ? { [URL]: answer } : {} })
  render(
    <AppProviders queryClient={createTestQueryClient()}>
      <MonthlySummaryCard currentMonth="2026-01" timezone="Europe/London" />
    </AppProviders>,
  )
  return spies
}

describe('monthly summary card', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('writes a summary only when asked', async () => {
    const { postSpy } = renderCard(okResult(null), okResult(written))
    const button = await screen.findByRole('button', { name: 'Write summary' })
    expect(postSpy).not.toHaveBeenCalled()

    await userEvent.click(button)

    expect(await screen.findByText(written.text)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Write again' })).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(URL, { body: { month: '2026-01', language: 'en' } })
  })

  it('shows the one written earlier', async () => {
    renderCard(okResult(written))

    expect(await screen.findByText(written.text)).toBeInTheDocument()
    expect(screen.getByText(/^Written on .*AI can make mistakes\.$/)).toBeInTheDocument()
  })

  it('explains a month without data, and forgets the error in another month', async () => {
    renderCard(okResult(null), errorResult(422, 'NOTHING_TO_SUMMARIZE'))
    await userEvent.click(await screen.findByRole('button', { name: 'Write summary' }))
    expect(await screen.findByText(/no income or expenses in this month/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /December 2025/ }))

    expect(await screen.findByRole('button', { name: 'Write summary' })).toBeInTheDocument()
    expect(screen.queryByText(/no income or expenses in this month/)).not.toBeInTheDocument()
  })

  it('has no months in the future', async () => {
    renderCard(okResult(null))

    expect(await screen.findByRole('button', { name: /February 2026/ })).toBeDisabled()
  })
})
