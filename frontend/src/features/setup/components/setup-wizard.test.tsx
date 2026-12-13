import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { LANGUAGE_STORAGE_KEY } from '@/i18n/language'
import { THEME_STORAGE_KEY } from '@/lib/theme'
import { errorResult, healthy, mockApi, okResult, type MockResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

// The browser's own zone and language would make these tests depend on the machine running them.
vi.mock('../browser-guess', () => ({
  guessForUser: () => ({ currency: 'TRY', timeZone: 'Europe/Istanbul' }),
}))

const ME_URL = '/api/v1/me'
const SETUP_COMPLETE_URL = '/api/v1/me/setup-complete'

interface MockOptions {
  needsSetup?: boolean
  failPatch?: boolean
  failComplete?: boolean
}

/** A server that remembers what was saved, like the real one. */
function mockServer({
  needsSetup = true,
  failPatch = false,
  failComplete = false,
}: MockOptions = {}) {
  let current = { ...testUser, default_currency: 'USD', timezone: 'UTC', needs_setup: needsSetup }
  return mockApi({
    get: { '/api/v1/auth/me': () => okResult(current), '/api/v1/health': healthy() },
    patch: {
      [ME_URL]: (init): MockResult => {
        if (failPatch) return errorResult(500, 'INTERNAL_ERROR')
        current = { ...current, ...(init as { body: object }).body }
        return okResult(current)
      },
    },
    post: {
      [SETUP_COMPLETE_URL]: (): MockResult => {
        if (failComplete) return errorResult(500, 'INTERNAL_ERROR')
        current = { ...current, needs_setup: false }
        return okResult(current)
      },
    },
  })
}

const stepHeading = (name: string) => screen.findByRole('heading', { level: 1, name })
const button = (name: string) => screen.getByRole('button', { name })

describe('first-time setup', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.removeItem(THEME_STORAGE_KEY)
    document.documentElement.classList.remove('dark')
  })

  it('sends a signed-in user who still needs setup to the setup page', async () => {
    mockServer()
    const { router } = renderApp('/budgets')

    expect(await stepHeading('Welcome to Hesapça!')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/setup')
    expect(screen.getByText('Add your account or card.')).toBeInTheDocument()
    expect(screen.queryByText(/^Step/)).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })

  it('sends a user who is done from the setup page to the dashboard', async () => {
    mockServer({ needsSetup: false })
    const { router } = renderApp('/setup')

    expect(await stepHeading('Dashboard')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('goes through every step, saves the guesses and ends on the dashboard', async () => {
    const user = userEvent.setup()
    const { patchSpy, postSpy } = mockServer()
    const { router } = renderApp('/')

    expect(await stepHeading('Welcome to Hesapça!')).toHaveFocus()
    await user.click(button('Get started'))

    const language = await stepHeading('Language')
    expect(language).toHaveFocus()
    expect(screen.getByText('Step 1 of 4')).toBeInTheDocument()
    await user.click(button('Next'))

    const currency = await stepHeading('Default currency')
    expect(currency).toHaveFocus()
    expect(screen.getByText('Step 2 of 4')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Default currency' })).toHaveTextContent('TRY')
    await user.click(button('Next'))

    const timeZone = await stepHeading('Time zone')
    expect(timeZone).toHaveFocus()
    expect(screen.getByRole('combobox', { name: 'Time zone' })).toHaveTextContent('Europe/Istanbul')
    await user.click(button('Next'))

    expect(await stepHeading('Appearance')).toHaveFocus()
    expect(screen.getByText('Step 4 of 4')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Dark' }))
    await user.click(button('Finish'))

    expect(await stepHeading('Dashboard')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(patchSpy).toHaveBeenNthCalledWith(1, ME_URL, { body: { default_currency: 'TRY' } })
    expect(patchSpy).toHaveBeenNthCalledWith(2, ME_URL, { body: { timezone: 'Europe/Istanbul' } })
    expect(postSpy).toHaveBeenCalledWith(SETUP_COMPLETE_URL)
    expect(document.documentElement).toHaveClass('dark')
  })

  it('lets the user go back and pick another value', async () => {
    const user = userEvent.setup()
    const { patchSpy } = mockServer()
    renderApp('/')

    await stepHeading('Welcome to Hesapça!')
    await user.click(button('Get started'))
    await stepHeading('Language')
    await user.click(button('Next'))
    await stepHeading('Default currency')
    await user.click(button('Back'))

    await stepHeading('Language')
    await user.click(button('Back'))

    expect(await stepHeading('Welcome to Hesapça!')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
    expect(patchSpy).not.toHaveBeenCalled()
  })

  it('keeps the account value when a step is skipped', async () => {
    const user = userEvent.setup()
    const { patchSpy } = mockServer()
    renderApp('/setup?step=currency')

    await stepHeading('Default currency')
    await user.click(button('Skip'))
    await stepHeading('Time zone')
    await user.click(button('Next'))
    await stepHeading('Appearance')

    expect(patchSpy).toHaveBeenCalledTimes(1)
    expect(patchSpy).toHaveBeenCalledWith(ME_URL, { body: { timezone: 'Europe/Istanbul' } })
  })

  it('finishes from the last step when it is skipped', async () => {
    const user = userEvent.setup()
    const { postSpy } = mockServer()
    renderApp('/setup?step=theme')

    await stepHeading('Appearance')
    await user.click(button('Skip'))

    expect(await stepHeading('Dashboard')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(SETUP_COMPLETE_URL)
  })

  it('leaves at once with Skip setup and saves nothing', async () => {
    const user = userEvent.setup()
    const { patchSpy, postSpy } = mockServer()
    renderApp('/')

    await stepHeading('Welcome to Hesapça!')
    await user.click(button('Skip setup'))

    expect(await stepHeading('Dashboard')).toBeInTheDocument()
    expect(patchSpy).not.toHaveBeenCalled()
    expect(postSpy).toHaveBeenCalledTimes(1)
  })

  it('stays on the same step when the language changes', async () => {
    const user = userEvent.setup()
    mockServer()
    const { router } = renderApp('/setup?step=language')

    await stepHeading('Language')
    await user.click(screen.getByRole('combobox', { name: 'Language' }))
    await user.click(await screen.findByRole('option', { name: 'Türkçe' }))

    const heading = await stepHeading('Dil')
    expect(screen.getByText('Adım 1/4')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?step=language')
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('tr')
    expect(heading).toHaveFocus()

    await user.click(button('İleri'))
    expect(await stepHeading('Varsayılan para birimi')).toBeInTheDocument()
    expect(screen.getByText('Adım 2/4')).toBeInTheDocument()
  })

  it('keeps a saved choice when the language changes afterwards', async () => {
    const user = userEvent.setup()
    const { patchSpy } = mockServer()
    renderApp('/setup?step=currency')

    await stepHeading('Default currency')
    await user.click(screen.getByRole('combobox', { name: 'Default currency' }))
    await user.click(await screen.findByRole('option', { name: /^EUR/ }))
    await user.click(button('Next'))
    await stepHeading('Time zone')
    await user.click(button('Back'))
    await stepHeading('Default currency')
    await user.click(button('Back'))
    await stepHeading('Language')
    await user.click(screen.getByRole('combobox', { name: 'Language' }))
    await user.click(await screen.findByRole('option', { name: 'Türkçe' }))
    await stepHeading('Dil')
    await user.click(button('İleri'))
    await stepHeading('Varsayılan para birimi')

    expect(screen.getByRole('combobox', { name: 'Varsayılan para birimi' })).toHaveTextContent(
      'EUR',
    )
    await user.click(button('İleri'))
    await stepHeading('Saat dilimi')
    expect(patchSpy).toHaveBeenLastCalledWith(ME_URL, { body: { default_currency: 'EUR' } })
  })

  it('opens the step named in the address and falls back to the first for an unknown one', async () => {
    mockServer()
    const { unmount } = renderApp('/setup?step=timezone')
    expect(await stepHeading('Time zone')).toBeInTheDocument()
    expect(screen.getByText('Step 3 of 4')).toBeInTheDocument()
    unmount()

    renderApp('/setup?step=nonsense')
    expect(await stepHeading('Welcome to Hesapça!')).toBeInTheDocument()
  })

  it('shows an error and stays on the step when saving fails, and the step can still be skipped', async () => {
    const user = userEvent.setup()
    mockServer({ failPatch: true })
    const { router } = renderApp('/setup?step=currency')

    await stepHeading('Default currency')
    await user.click(button('Next'))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save this.')
    expect(router.state.location.search).toBe('?step=currency')

    await user.click(button('Skip'))
    expect(await stepHeading('Time zone')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows an error and stays on the page when finishing fails', async () => {
    const user = userEvent.setup()
    mockServer({ failComplete: true })
    renderApp('/')

    await stepHeading('Welcome to Hesapça!')
    await user.click(button('Skip setup'))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not finish the setup.')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Welcome to Hesapça!' }),
    ).toBeInTheDocument()
    expect(button('Skip setup')).toBeEnabled()
  })
})
