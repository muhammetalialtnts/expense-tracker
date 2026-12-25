import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { navItems } from '@/config/navigation'
import { MESSAGES } from '@/i18n/messages'
import { errorResult, mockApi, mockSignedIn, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

describe('app shell', () => {
  beforeEach(() => {
    mockSignedIn()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows every main navigation link', async () => {
    renderApp('/')

    const nav = await screen.findByRole('navigation', { name: 'Main' })
    // Pages that need AI features show up only once they are on.
    for (const item of navItems.filter((navItem) => !navItem.requiresAi)) {
      expect(
        within(nav).getByRole('link', { name: MESSAGES.en.shell.nav[item.page] }),
      ).toBeInTheDocument()
    }
  })

  it('lists transactions, budgets, goals and the household together under Spending', async () => {
    renderApp('/')

    const group = await screen.findByRole('list', { name: 'Spending' })
    const names = within(group)
      .getAllByRole('link')
      .map((link) => link.textContent)
    expect(names).toEqual([
      'Transactions',
      'Budgets',
      'Savings goals',
      'Product prices',
      'Household',
      'Recurring',
    ])
  })

  it('renders the dashboard at the root URL and marks it active', async () => {
    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'data-active',
      'true',
    )
  })

  it('navigates to a page when its sidebar link is clicked', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/')

    const nav = await screen.findByRole('navigation', { name: 'Main' })
    await user.click(within(nav).getByRole('link', { name: 'Reports' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/reports')
  })

  it('shows a 404 page for unknown URLs', async () => {
    renderApp('/does-not-exist')

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/')
  })

  it('reports the API as online when the health check passes', async () => {
    renderApp('/')

    expect(await screen.findByText('API online')).toBeInTheDocument()
  })

  it('reports the API as offline when the health check fails', async () => {
    mockApi({
      get: {
        '/api/v1/auth/me': okResult(testUser),
        '/api/v1/health': errorResult(503, 'SERVICE_UNAVAILABLE', 'down'),
      },
    })
    renderApp('/')

    expect(await screen.findByText('API offline')).toBeInTheDocument()
  })
})
