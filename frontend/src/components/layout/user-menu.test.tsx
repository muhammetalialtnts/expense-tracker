import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { meQueryKey } from '@/features/auth/api'
import { healthQueryKey } from '@/features/health/api'
import {
  errorResult,
  healthy,
  mockApi,
  mockSignedIn,
  noContentResult,
  notAuthenticated,
  okResult,
  testUser,
} from '@/test/api-mock'
import { renderApp } from '@/test/render'

const LOGOUT_URL = '/api/v1/auth/logout'

async function openUserMenu() {
  const user = userEvent.setup()
  const rendered = renderApp('/budgets')
  await user.click(await screen.findByRole('button', { name: 'User menu' }))
  return { user, ...rendered }
}

describe('user menu', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("shows the signed-in user's name and email", async () => {
    mockSignedIn()
    await openUserMenu()

    const menu = await screen.findByRole('menu')
    expect(menu).toHaveTextContent('Ada Lovelace')
    expect(menu).toHaveTextContent('ada@example.com')
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toHaveAttribute('href', '/settings')
  })

  it('logs out, forgets cached data and goes to /login', async () => {
    let hasSession = true
    const { postSpy } = mockApi({
      get: {
        '/api/v1/auth/me': () => (hasSession ? okResult(testUser) : notAuthenticated()),
        '/api/v1/health': healthy(),
      },
      post: {
        [LOGOUT_URL]: () => {
          hasSession = false
          return noContentResult()
        },
      },
    })
    const { user, router, queryClient } = await openUserMenu()

    await user.click(await screen.findByRole('menuitem', { name: 'Log out' }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(postSpy).toHaveBeenCalledWith(LOGOUT_URL)
    expect(queryClient.getQueryData(meQueryKey)).toBeNull()
    expect(queryClient.getQueryData(healthQueryKey)).toBeUndefined()
  })

  it('stays signed in and says so when logging out fails', async () => {
    mockSignedIn({ [LOGOUT_URL]: errorResult(500, 'INTERNAL_ERROR') })
    const { user, router } = await openUserMenu()

    await user.click(await screen.findByRole('menuitem', { name: 'Log out' }))

    expect(await screen.findByText('Could not sign out. Please try again.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/budgets')
  })
})
