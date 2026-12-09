import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { navItems } from '@/config/navigation'
import { apiClient } from '@/lib/api-client'
import { renderApp } from '@/test/render'

function mockHealth(ok: boolean) {
  const response = new Response(null, { status: ok ? 200 : 503 })
  const result = ok
    ? { data: { status: 'ok', database: 'ok' }, response }
    : { error: { error: { code: 'SERVICE_UNAVAILABLE', message: 'down' } }, response }
  vi.spyOn(apiClient, 'GET').mockResolvedValue(result as never)
}

describe('app shell', () => {
  beforeEach(() => {
    mockHealth(true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows every main navigation link', () => {
    renderApp('/')

    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const item of navItems) {
      expect(within(nav).getByRole('link', { name: item.title })).toBeInTheDocument()
    }
  })

  it('renders the dashboard at the root URL and marks it active', () => {
    renderApp('/')

    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'data-active',
      'true',
    )
  })

  it('navigates to a page when its sidebar link is clicked', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/')

    const nav = screen.getByRole('navigation', { name: 'Main' })
    await user.click(within(nav).getByRole('link', { name: 'Budgets' }))

    expect(router.state.location.pathname).toBe('/budgets')
    expect(screen.getByRole('heading', { level: 1, name: 'Budgets' })).toBeInTheDocument()
    expect(screen.getByText('This page is built in task T-041.')).toBeInTheDocument()
  })

  it('shows a 404 page for unknown URLs', () => {
    renderApp('/does-not-exist')

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/')
  })

  it('reports the API as online when the health check passes', async () => {
    renderApp('/')

    expect(await screen.findByText('API online')).toBeInTheDocument()
  })

  it('reports the API as offline when the health check fails', async () => {
    mockHealth(false)
    renderApp('/')

    expect(await screen.findByText('API offline')).toBeInTheDocument()
  })
})
