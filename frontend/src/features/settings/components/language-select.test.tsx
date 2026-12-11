import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { LANGUAGE_STORAGE_KEY } from '@/i18n/language'
import { formatMoney } from '@/lib/money'
import { mockSignedIn } from '@/test/api-mock'
import { renderApp } from '@/test/render'
import { setActiveLanguage } from '@/i18n/current'

describe('language setting', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('switches the whole interface to Turkish and remembers the choice', async () => {
    const user = userEvent.setup()
    mockSignedIn()
    renderApp('/settings')

    await user.click(await screen.findByRole('combobox', { name: 'Language' }))
    await user.click(await screen.findByRole('option', { name: 'Türkçe' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Ayarlar' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Ana menü' })
    expect(within(nav).getByRole('link', { name: 'İşlemler' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Dil' })).toHaveTextContent('Türkçe')
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('tr')
    expect(document.documentElement.lang).toBe('tr')
    // Amounts follow the language too: Turkish groups thousands with "." and uses "," for decimals.
    expect(formatMoney(123_456, 'EUR')).toBe(formatMoney(123_456, 'EUR', { locale: 'tr-TR' }))
  })

  it('switches back to English', async () => {
    const user = userEvent.setup()
    // As if the page loaded with Turkish saved.
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'tr')
    setActiveLanguage('tr')
    mockSignedIn()
    renderApp('/settings')

    await user.click(await screen.findByRole('combobox', { name: 'Dil' }))
    await user.click(await screen.findByRole('option', { name: 'English' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
  })
})
