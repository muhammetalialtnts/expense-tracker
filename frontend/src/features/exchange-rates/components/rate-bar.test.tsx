import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { setActiveLanguage } from '@/i18n/current'
import { errorResult, healthy, mockApi, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import type { LatestRates } from '../api'
import { RATE_BAR_STORAGE_KEY, setRateBarVisible } from '../rate-bar-preference'

const LATEST_PATH = '/api/v1/exchange-rates/latest'
const SWITCH_NAME = 'Show rates at the top of every page'

const latest: LatestRates = {
  base_currency: 'TRY',
  rate_date: '2026-12-11',
  rates: [
    { currency: 'USD', rate: '51.0035000000' },
    { currency: 'KRW', rate: '0.0383900000' },
  ],
}

function renderSettings(rates: Parameters<typeof mockApi>[0]['get'] = {}) {
  const spies = mockApi({
    get: {
      '/api/v1/auth/me': okResult({ ...testUser, default_currency: 'TRY' }),
      '/api/v1/health': healthy(),
      [LATEST_PATH]: okResult(latest),
      ...rates,
    },
  })
  renderApp('/settings')
  return spies
}

const findBar = () => screen.findByRole('region', { name: 'Exchange rates' })
const queryBar = () => screen.queryByRole('region', { name: 'Exchange rates' })

describe('rate bar', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setRateBarVisible(true)
    window.localStorage.removeItem(RATE_BAR_STORAGE_KEY)
  })

  it('shows the newest rates and their day, once for screen readers', async () => {
    renderSettings()

    const items = within(await findBar()).getAllByRole('listitem')

    expect(items.map((item) => item.textContent)).toEqual([
      'Rates of Dec 11, 2026',
      'USD TRY 51.004',
      'KRW TRY 0.03839',
    ])
  })

  it('follows the interface language', async () => {
    setActiveLanguage('tr')
    renderSettings()

    const bar = await screen.findByRole('region', { name: 'Döviz kurları' })

    expect(within(bar).getAllByRole('listitem')[1]).toHaveTextContent('USD ₺51,004')
  })

  it('can be closed, and turned back on in Settings', async () => {
    const user = userEvent.setup()
    renderSettings()

    await user.click(within(await findBar()).getByRole('button', { name: 'Hide exchange rates' }))

    expect(queryBar()).not.toBeInTheDocument()
    expect(await screen.findByText(/turn them back on in Settings/)).toBeInTheDocument()
    expect(window.localStorage.getItem(RATE_BAR_STORAGE_KEY)).toBe('hidden')
    const toggle = screen.getByRole('switch', { name: SWITCH_NAME })
    expect(toggle).not.toBeChecked()

    await user.click(toggle)

    expect(await findBar()).toBeInTheDocument()
    expect(window.localStorage.getItem(RATE_BAR_STORAGE_KEY)).toBe('visible')
  })

  it('asks for no rates while it is hidden', async () => {
    setRateBarVisible(false)
    const { getSpy } = renderSettings()

    expect(await screen.findByRole('switch', { name: SWITCH_NAME })).not.toBeChecked()

    expect(getSpy).not.toHaveBeenCalledWith(LATEST_PATH)
    expect(queryBar()).not.toBeInTheDocument()
  })

  it.each([
    ['there are no rates', okResult({ ...latest, rate_date: null, rates: [] })],
    ['the request fails', errorResult(404, 'NOT_FOUND')],
  ])('is left out when %s', async (_case, result) => {
    const { getSpy } = renderSettings({ [LATEST_PATH]: result })

    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(LATEST_PATH)
    })

    expect(queryBar()).not.toBeInTheDocument()
  })
})
