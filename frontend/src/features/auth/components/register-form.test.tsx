import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { setActiveLanguage } from '@/i18n/current'
import { errorResult, mockSignedOut, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

const REGISTER_URL = '/api/v1/auth/register'

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, password = 'long enough') {
  await user.type(screen.getByLabelText('Name'), 'Ada Lovelace')
  await user.type(screen.getByLabelText('Email'), 'ada@example.com')
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Create account' }))
}

async function openRegisterPage() {
  const user = userEvent.setup()
  const rendered = renderApp('/register')
  await screen.findByRole('heading', { name: 'Create an account' })
  return { user, ...rendered }
}

describe('register form', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('asks for a new password with a hint about its length', async () => {
    mockSignedOut()
    await openRegisterPage()

    const password = screen.getByLabelText('Password')
    expect(password).toHaveAttribute('autocomplete', 'new-password')
    expect(password).toHaveAccessibleDescription('At least 8 characters.')
    expect(screen.getByLabelText('Name')).toHaveAttribute('autocomplete', 'name')
  })

  it('rejects a short password without calling the API', async () => {
    const { postSpy } = mockSignedOut()
    const { user } = await openRegisterPage()

    await fillAndSubmit(user, 'short')

    expect(await screen.findByText('Password must be at least 8 characters.')).toBeInTheDocument()
    expect(postSpy).not.toHaveBeenCalled()
  })

  it('creates the account, signs in and opens the dashboard', async () => {
    const { postSpy } = mockSignedOut({ [REGISTER_URL]: okResult(testUser, 201) })
    const { user, router } = await openRegisterPage()

    await fillAndSubmit(user)

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(await screen.findByText('Welcome, Ada Lovelace!')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(REGISTER_URL, {
      body: {
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        password: 'long enough',
        language: 'en',
      },
    })
  })

  it('sends the interface language so the default categories match it', async () => {
    setActiveLanguage('tr')
    const { postSpy } = mockSignedOut({ [REGISTER_URL]: okResult(testUser, 201) })
    const user = userEvent.setup()
    renderApp('/register')

    await user.type(await screen.findByLabelText('Ad'), 'Ada Lovelace')
    await user.type(screen.getByLabelText('E-posta'), 'ada@example.com')
    await user.type(screen.getByLabelText('Şifre'), 'long enough')
    await user.click(screen.getByRole('button', { name: 'Hesap oluştur' }))

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalled()
    })
    expect(postSpy).toHaveBeenCalledWith(REGISTER_URL, {
      body: expect.objectContaining({ language: 'tr' }) as unknown,
    })
  })

  it('shows a duplicate email on the email field', async () => {
    mockSignedOut({ [REGISTER_URL]: errorResult(409, 'EMAIL_ALREADY_REGISTERED') })
    const { user, router } = await openRegisterPage()

    await fillAndSubmit(user)

    expect(
      await screen.findByText('An account with this email already exists.'),
    ).toBeInTheDocument()
    const email = screen.getByLabelText('Email')
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveAccessibleDescription('An account with this email already exists.')
    expect(email).toHaveFocus()
    expect(router.state.location.pathname).toBe('/register')
  })
})
