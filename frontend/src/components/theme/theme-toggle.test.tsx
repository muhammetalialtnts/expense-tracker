import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { THEME_STORAGE_KEY } from '@/lib/theme'
import { mockSystemColorScheme } from '@/test/match-media'

import { ThemeProvider } from './theme-provider'
import { ThemeToggle } from './theme-toggle'
import { LanguageProvider } from '@/i18n/language-provider'

const root = document.documentElement

function renderToggle() {
  return render(
    <ThemeProvider>
      <LanguageProvider>
        <ThemeToggle />
      </LanguageProvider>
    </ThemeProvider>,
  )
}

async function chooseTheme(label: 'Light' | 'Dark' | 'System') {
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /^Theme:/ }))
  await user.click(screen.getByRole('menuitemradio', { name: label }))
}

describe('theme toggle', () => {
  let systemScheme: ReturnType<typeof mockSystemColorScheme>

  beforeEach(() => {
    systemScheme = mockSystemColorScheme(false)
  })

  afterEach(() => {
    systemScheme.restore()
    localStorage.clear()
    root.className = ''
    root.removeAttribute('style')
  })

  it('follows the system preference by default', () => {
    systemScheme.setDark(true)
    renderToggle()

    expect(screen.getByRole('button', { name: 'Theme: System' })).toBeInTheDocument()
    expect(root).toHaveClass('dark')
  })

  it('reacts when the system preference changes while on "system"', () => {
    renderToggle()
    expect(root).not.toHaveClass('dark')

    act(() => {
      systemScheme.setDark(true)
    })
    expect(root).toHaveClass('dark')

    act(() => {
      systemScheme.setDark(false)
    })
    expect(root).not.toHaveClass('dark')
  })

  it('applies and saves an explicit choice', async () => {
    renderToggle()

    await chooseTheme('Dark')

    expect(root).toHaveClass('dark')
    expect(root.style.colorScheme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(screen.getByRole('button', { name: 'Theme: Dark' })).toBeInTheDocument()
  })

  it('keeps a saved choice over the system preference, also after the system changes', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    systemScheme.setDark(true)
    renderToggle()

    expect(root).not.toHaveClass('dark')
    act(() => {
      systemScheme.setDark(false)
      systemScheme.setDark(true)
    })
    expect(root).not.toHaveClass('dark')
  })

  it('goes back to the system preference when "System" is chosen', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    systemScheme.setDark(true)
    renderToggle()

    await chooseTheme('System')

    expect(root).toHaveClass('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
  })

  it('picks up a choice made in another tab', () => {
    renderToggle()

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'dark' }),
      )
    })

    expect(root).toHaveClass('dark')
  })
})
