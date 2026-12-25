import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  errorResult,
  healthy,
  mockApi,
  type MockResult,
  noContentResult,
  notAuthenticated,
  okResult,
  testUser,
} from '@/test/api-mock'
import { renderApp } from '@/test/render'

const URL = '/api/v1/email-settings'
const CONFIRM = `${URL}/confirm`
const UNSUBSCRIBE = `${URL}/unsubscribe/{token}`
const LABEL = 'Send me emails'
const AI_LABEL = 'Explain the news with AI'

const off = {
  is_available: true,
  is_enabled: false,
  is_confirmed: false,
  has_ai_explanations: false,
}
const aiStatus = { is_available: true, is_enabled: true, used_today: 0, daily_limit: 50 }
const waiting = { ...off, is_enabled: true }
const on = { ...waiting, is_confirmed: true }

async function openSettings(
  current: MockResult,
  saved?: MockResult,
  resent?: MockResult,
  isAiOn = false,
) {
  const spies = mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      [URL]: current,
      '/api/v1/ai/status': okResult({ ...aiStatus, is_enabled: isAiOn }),
    },
    put: saved ? { [URL]: saved } : {},
    post: resent ? { [`${URL}/confirmation`]: resent } : {},
  })
  renderApp('/settings')
  await screen.findByRole('heading', { level: 1, name: 'Settings' })
  return spies
}

function openLink(path: string, post: Record<string, MockResult>) {
  const spies = mockApi({
    get: { '/api/v1/auth/me': notAuthenticated(), '/api/v1/health': healthy() },
    post,
  })
  renderApp(path)
  return spies
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('email settings card', () => {
  it('turns emails on and asks to open the link', async () => {
    const { putSpy } = await openSettings(okResult(off), okResult(waiting))
    const toggle = await screen.findByRole('switch', { name: LABEL })
    expect(toggle).not.toBeChecked()

    await userEvent.click(toggle)

    expect(await screen.findByText(/We sent a link to ada@example.com/)).toBeInTheDocument()
    expect(putSpy).toHaveBeenCalledWith(URL, { body: { is_enabled: true, language: 'en' } })
  })

  it('offers AI explanations as a choice of their own', async () => {
    const { putSpy } = await openSettings(
      okResult(on),
      okResult({ ...on, has_ai_explanations: true }),
      undefined,
      true,
    )
    const toggle = await screen.findByRole('switch', { name: AI_LABEL })
    expect(toggle).not.toBeChecked()
    expect(screen.getByText(/can then be sent to Google/)).toBeInTheDocument()

    await userEvent.click(toggle)

    await waitFor(() => {
      expect(toggle).toBeChecked()
    })
    expect(putSpy).toHaveBeenCalledWith(URL, {
      body: { is_enabled: true, language: 'en', has_ai_explanations: true },
    })
  })

  it('does not offer explanations without AI or without emails', async () => {
    await openSettings(okResult(on))
    await screen.findByRole('switch', { name: LABEL })
    expect(screen.queryByRole('switch', { name: AI_LABEL })).not.toBeInTheDocument()
  })

  it('sends the link again', async () => {
    await openSettings(okResult(waiting), undefined, noContentResult())

    await userEvent.click(await screen.findByRole('button', { name: 'Send the link again' }))

    expect(await screen.findByText('The link is on its way.')).toBeInTheDocument()
  })

  it('says when too many links were asked for', async () => {
    await openSettings(okResult(waiting), undefined, errorResult(429, 'RATE_LIMITED'))

    await userEvent.click(await screen.findByRole('button', { name: 'Send the link again' }))

    expect(await screen.findByText(/try again in an hour/)).toBeInTheDocument()
  })

  it('shows where the emails go once confirmed', async () => {
    await openSettings(okResult(on))

    expect(await screen.findByText('Emails go to ada@example.com.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send the link again' })).not.toBeInTheDocument()
  })

  it('goes back when the email could not be sent', async () => {
    await openSettings(okResult(off), errorResult(503, 'EMAIL_FAILED'))
    const toggle = await screen.findByRole('switch', { name: LABEL })

    await userEvent.click(toggle)

    expect(await screen.findByText(/could not be sent/)).toBeInTheDocument()
    expect(toggle).not.toBeChecked()
  })

  it('is not there on a server without email', async () => {
    await openSettings(okResult({ ...off, is_available: false }))

    await vi.waitFor(() => {
      expect(screen.queryByText('Email notifications')).not.toBeInTheDocument()
    })
  })
})

describe('links in the emails', () => {
  it('confirms the address signed out, but only after a click', async () => {
    const { postSpy } = openLink('/email/confirm#abc-123', { [CONFIRM]: noContentResult() })
    const button = await screen.findByRole('button', { name: 'Confirm address' })
    expect(postSpy).not.toHaveBeenCalled()

    await userEvent.click(button)

    expect(await screen.findByText(/Your address is confirmed/)).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(CONFIRM, { body: { token: 'abc-123' } })
  })

  it('turns emails off signed out', async () => {
    const { postSpy } = openLink('/email/unsubscribe#abc-123', { [UNSUBSCRIBE]: noContentResult() })

    await userEvent.click(await screen.findByRole('button', { name: 'Turn emails off' }))

    expect(await screen.findByText(/Emails are off/)).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(UNSUBSCRIBE, { params: { path: { token: 'abc-123' } } })
  })

  it('explains an old link', async () => {
    openLink('/email/confirm#old', { [CONFIRM]: errorResult(400, 'CONFIRMATION_INVALID') })

    await userEvent.click(await screen.findByRole('button', { name: 'Confirm address' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/does not work any more/)
  })

  it('offers nothing to click without a token', async () => {
    openLink('/email/confirm', {})

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
