import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  healthy,
  mockApi,
  mockSignedIn,
  mockSignedOut,
  notAuthenticated,
  okResult,
  testUser,
} from '@/test/api-mock'
import { renderApp } from '@/test/render'

describe('route guards', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows a loading state while the session is checked', async () => {
    mockSignedIn()
    renderApp('/')

    expect(screen.getByRole('status')).toHaveTextContent('Checking your session…')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('renders a protected page for a signed-in user', async () => {
    mockSignedIn()
    const { router } = renderApp('/budgets')

    expect(await screen.findByRole('heading', { level: 1, name: 'Budgets' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/budgets')
  })

  it('redirects to /login and remembers the page when there is no session', async () => {
    mockSignedOut()
    const { router } = renderApp('/budgets?month=2026-12')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.state).toEqual({ from: '/budgets?month=2026-12' })
  })

  it('sends a signed-in user away from /login', async () => {
    mockSignedIn()
    const { router } = renderApp('/login')

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('offers a retry when the session check cannot reach the server', async () => {
    const user = userEvent.setup()
    let isServerUp = false
    mockApi({
      get: {
        '/api/v1/auth/me': () => {
          if (!isServerUp) throw new TypeError('Failed to fetch')
          return okResult(testUser)
        },
        '/api/v1/health': healthy(),
      },
    })
    renderApp('/')

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not check your session')

    isServerUp = true
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('still shows the login form when the session check fails', async () => {
    mockApi({ get: {} })
    renderApp('/login')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('treats a 401 from /auth/me as signed out, not as an error', async () => {
    mockApi({ get: { '/api/v1/auth/me': notAuthenticated() } })
    renderApp('/register')

    expect(await screen.findByRole('heading', { name: 'Create an account' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
