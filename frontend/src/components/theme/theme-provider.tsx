import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'

import {
  applyTheme,
  DARK_SCHEME_QUERY,
  DEFAULT_THEME_PREFERENCE,
  isThemePreference,
  readStoredThemePreference,
  resolveTheme,
  storeThemePreference,
  systemPrefersDark,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from '@/lib/theme'

import { ThemeContext, type ThemeContextValue } from './theme-context'

function subscribeToSystemScheme(onChange: () => void): () => void {
  const query = window.matchMedia(DARK_SCHEME_QUERY)
  query.addEventListener('change', onChange)
  return () => {
    query.removeEventListener('change', onChange)
  }
}

/**
 * Holds the theme choice, follows the system setting while "system" is chosen, and keeps `<html>`
 * in sync. Other tabs pick up a change through the `storage` event.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState(() => readStoredThemePreference())
  const prefersDark = useSyncExternalStore(subscribeToSystemScheme, systemPrefersDark)
  const resolvedTheme = resolveTheme(preference, prefersDark)

  // Layout effect: switch before the browser paints, so a change never shows a mixed frame.
  useLayoutEffect(() => {
    applyTheme(resolvedTheme)
  }, [resolvedTheme])

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== THEME_STORAGE_KEY) return
      setPreferenceState(
        isThemePreference(event.newValue) ? event.newValue : DEFAULT_THEME_PREFERENCE,
      )
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedTheme,
      setPreference: (next: ThemePreference) => {
        storeThemePreference(next)
        setPreferenceState(next)
      },
    }),
    [preference, resolvedTheme],
  )

  return <ThemeContext value={value}>{children}</ThemeContext>
}
