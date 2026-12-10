import indexHtml from '../../index.html?raw'
import {
  applyTheme,
  DARK_SCHEME_QUERY,
  readStoredThemePreference,
  resolveTheme,
  storeThemePreference,
  THEME_STORAGE_KEY,
} from './theme'

afterEach(() => {
  localStorage.clear()
})

describe('readStoredThemePreference', () => {
  it('falls back to "system" when nothing is saved', () => {
    expect(readStoredThemePreference()).toBe('system')
  })

  it.each(['light', 'dark', 'system'] as const)('reads a saved "%s"', (preference) => {
    storeThemePreference(preference)
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(preference)
    expect(readStoredThemePreference()).toBe(preference)
  })

  it('ignores values it does not know', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia')
    expect(readStoredThemePreference()).toBe('system')
  })

  it('falls back to "system" when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new DOMException('blocked', 'SecurityError')
      },
    } as unknown as Storage
    expect(readStoredThemePreference(blocked)).toBe('system')
  })
})

describe('resolveTheme', () => {
  it.each([
    ['light', true, 'light'],
    ['dark', false, 'dark'],
    ['system', true, 'dark'],
    ['system', false, 'light'],
  ] as const)('%s with system dark=%s → %s', (preference, prefersDark, expected) => {
    expect(resolveTheme(preference, prefersDark)).toBe(expected)
  })
})

describe('applyTheme', () => {
  it('sets the dark class and color-scheme on the root element', () => {
    const root = document.createElement('html')

    applyTheme('dark', root)
    expect(root).toHaveClass('dark')
    expect(root.style.colorScheme).toBe('dark')

    applyTheme('light', root)
    expect(root).not.toHaveClass('dark')
    expect(root.style.colorScheme).toBe('light')
  })
})

describe('index.html theme script', () => {
  // The inline script runs before the app to avoid a flash; it must use the same key and query.
  it('reads the same storage key and media query as lib/theme.ts', () => {
    expect(indexHtml).toContain(`'${THEME_STORAGE_KEY}'`)
    expect(indexHtml).toContain(`'${DARK_SCHEME_QUERY}'`)
  })
})
