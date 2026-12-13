import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { mockSignedIn } from '@/test/api-mock'
import { renderApp } from '@/test/render'

// The sidebar's useIsMobile hook reads window.innerWidth (shadcn's breakpoint is 768px).
const PHONE_WIDTH = 390
const DESKTOP_WIDTH = 1024

function setViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width })
}

describe('app layout on a phone', () => {
  beforeEach(() => {
    mockSignedIn()
    setViewportWidth(PHONE_WIDTH)
  })

  afterEach(() => {
    setViewportWidth(DESKTOP_WIDTH)
    vi.restoreAllMocks()
  })

  it('hides the navigation in a sheet opened by the menu button', async () => {
    const user = userEvent.setup()
    renderApp('/')

    const menuButton = await screen.findByRole('button', { name: 'Toggle navigation' })
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()

    await user.click(menuButton)

    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    expect(sheet).toContainElement(document.activeElement as HTMLElement)
  })

  it('closes the sheet and returns focus after picking a page', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/')

    const menuButton = await screen.findByRole('button', { name: 'Toggle navigation' })
    await user.click(menuButton)
    const sheet = await screen.findByRole('dialog')
    await user.click(within(sheet).getByRole('link', { name: 'Budgets' }))

    expect(router.state.location.pathname).toBe('/budgets')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    // Radix restores focus to what had it before the sheet opened.
    await waitFor(() => {
      expect(menuButton).toHaveFocus()
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'Budgets' })).toBeInTheDocument()
  })

  it('closes the sheet with Escape', async () => {
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Toggle navigation' }))
    await screen.findByRole('dialog')
    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})

describe('app layout for keyboard and screen reader users', () => {
  beforeEach(() => {
    mockSignedIn()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('offers to skip the menu first, without changing the address', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/budgets')
    const heading = await screen.findByRole('heading', { level: 1, name: 'Budgets' })

    await user.tab()
    expect(screen.getByRole('link', { name: 'Skip to the page' })).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(document.activeElement).toContainElement(heading)
    expect(router.state.location.hash).toBe('')
  })

  it('names the browser tab after the page', async () => {
    const { router } = renderApp('/budgets')
    await waitFor(() => {
      expect(document.title).toBe('Budgets · Hesapça')
    })

    await router.navigate('/')

    await waitFor(() => {
      expect(document.title).toBe('Dashboard · Hesapça')
    })
  })
})
