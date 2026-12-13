import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { errorResult, mockSignedOut, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

const LOGIN_URL = '/api/v1/auth/login'

async function openLoginPage(initialPath = '/login') {
  const user = userEvent.setup()
  const rendered = renderApp(initialPath)
  await screen.findByRole('heading', { name: 'Sign in' })
  return { user, ...rendered }
}

describe('login form', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('says what the app is and what it is for', async () => {
    mockSignedOut()
    await openLoginPage()

    expect(screen.getByText('Hesapça')).toBeInTheDocument()
    expect(screen.getByText(/See your subscriptions and spending/)).toBeInTheDocument()
  })

  it('labels its fields for password managers', async () => {
    mockSignedOut()
    await openLoginPage()

    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'email')
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password')
  })

  it('validates the fields before calling the API', async () => {
    const { postSpy } = mockSignedOut()
    const { user } = await openLoginPage()

    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Email')).toHaveFocus()

    await user.type(screen.getByLabelText('Email'), 'not-an-email')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument()
    expect(postSpy).not.toHaveBeenCalled()
  })

  it('signs in and returns to the page the user asked for', async () => {
    const { postSpy } = mockSignedOut({ [LOGIN_URL]: okResult(testUser) })
    const { user, router } = await openLoginPage('/budgets')

    await user.type(screen.getByLabelText('Email'), ' ada@example.com ')
    await user.type(screen.getByLabelText('Password'), 'correct horse')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Budgets' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/budgets')
    expect(postSpy).toHaveBeenCalledWith(LOGIN_URL, {
      body: { email: 'ada@example.com', password: 'correct horse' },
    })
    expect(screen.getByRole('button', { name: 'User menu' })).toHaveTextContent('AL')
  })

  it('shows wrong credentials as a form error', async () => {
    mockSignedOut({ [LOGIN_URL]: errorResult(401, 'INVALID_CREDENTIALS') })
    const { user, router } = await openLoginPage()

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
    expect(router.state.location.pathname).toBe('/login')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('explains rate limiting', async () => {
    mockSignedOut({ [LOGIN_URL]: errorResult(429, 'RATE_LIMITED') })
    const { user } = await openLoginPage()

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'whatever')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts.')
  })

  it('disables the submit button while signing in', async () => {
    let finishLogin: (value: undefined) => void = () => undefined
    const loginDone = new Promise<undefined>((resolve) => {
      finishLogin = resolve
    })
    mockSignedOut({
      [LOGIN_URL]: async () => {
        await loginDone
        return okResult(testUser)
      },
    })
    const { user } = await openLoginPage()

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'correct horse')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('button', { name: 'Signing in…' })).toBeDisabled()
    finishLogin(undefined)
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('links to registration, keeping the return path', async () => {
    mockSignedOut()
    const { user, router } = await openLoginPage('/reports')

    await user.click(screen.getByRole('link', { name: 'Create an account' }))

    expect(router.state.location.pathname).toBe('/register')
    expect(router.state.location.state).toEqual({ from: '/reports' })
  })
})
