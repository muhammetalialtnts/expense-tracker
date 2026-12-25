import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { errorResult, healthy, mockApi, okResult, testUser, type MockResult } from '@/test/api-mock'
import { renderApp } from '@/test/render'

const STATUS_URL = '/api/v1/ai/status'
const LABEL = 'Use AI features'

function status(isEnabled: boolean, isAvailable = true) {
  return { is_available: isAvailable, is_enabled: isEnabled, used_today: 3, daily_limit: 50 }
}

async function openSettings(current: MockResult, saved?: MockResult) {
  const spies = mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      [STATUS_URL]: current,
      // The other card on the page that loads something of its own.
      '/api/v1/email-settings': okResult({
        is_available: false,
        is_enabled: false,
        is_confirmed: false,
      }),
    },
    put: saved ? { [STATUS_URL]: saved } : {},
  })
  renderApp('/settings')
  await screen.findByRole('heading', { level: 1, name: 'Settings' })
  return spies
}

describe('AI settings card', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('says what is sent to Google and turns the features on', async () => {
    const { putSpy } = await openSettings(okResult(status(false)), okResult(status(true)))
    const toggle = await screen.findByRole('switch', { name: LABEL })
    expect(toggle).not.toBeChecked()
    expect(toggle).toHaveAccessibleDescription(/sent to Google.*18 or older/)

    await userEvent.click(toggle)

    expect(await screen.findByText('Used today: 3 of 50')).toBeInTheDocument()
    expect(toggle).toBeChecked()
    expect(putSpy).toHaveBeenCalledWith(STATUS_URL, { body: { is_enabled: true } })
  })

  it('goes back when saving fails', async () => {
    await openSettings(okResult(status(false)), errorResult(503, 'AI_UNAVAILABLE'))
    const toggle = await screen.findByRole('switch', { name: LABEL })

    await userEvent.click(toggle)

    expect(await screen.findByText('AI features are not available right now.')).toBeInTheDocument()
    expect(toggle).not.toBeChecked()
  })

  it('is not there on a server without AI', async () => {
    const { getSpy } = await openSettings(okResult(status(false, false)))

    await vi.waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(STATUS_URL)
    })
    await vi.waitFor(() => {
      expect(screen.queryByText('AI features')).not.toBeInTheDocument()
    })
  })

  it('can still be turned off on a server that lost its AI', async () => {
    await openSettings(okResult(status(true, false)))

    expect(await screen.findByRole('switch', { name: LABEL })).toBeChecked()
  })

  it('offers to try again when it cannot be loaded', async () => {
    await openSettings(errorResult(400, 'BAD_REQUEST'))

    expect(await screen.findByText('Could not load this setting.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
