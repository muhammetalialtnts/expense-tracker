/**
 * Colour theme helpers. People pick light, dark or "system"; the choice is kept in localStorage and
 * applied as the `dark` class on `<html>` (Tailwind's `dark:` variant and the `.dark` CSS variables).
 *
 * `index.html` runs a copy of this logic inline before the app loads, so the page never flashes the
 * wrong theme. Keep the storage key and the class there in sync with this file.
 */

export const THEME_PREFERENCES = ['light', 'dark', 'system'] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]
export type ResolvedTheme = Exclude<ThemePreference, 'system'>

export const THEME_STORAGE_KEY = 'expense-tracker-theme'
export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'system'
export const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)'
const DARK_CLASS = 'dark'

export function isThemePreference(value: unknown): value is ThemePreference {
  return THEME_PREFERENCES.some((preference) => preference === value)
}

/** The saved choice, or "system" when nothing (or something invalid) is saved. */
export function readStoredThemePreference(storage: Storage = window.localStorage): ThemePreference {
  try {
    const stored = storage.getItem(THEME_STORAGE_KEY)
    return isThemePreference(stored) ? stored : DEFAULT_THEME_PREFERENCE
  } catch {
    // Storage can be blocked (privacy mode, sandboxed iframes); fall back to the default.
    return DEFAULT_THEME_PREFERENCE
  }
}

export function storeThemePreference(
  preference: ThemePreference,
  storage: Storage = window.localStorage,
): void {
  try {
    storage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Not saving is acceptable: the choice still applies until the page is reloaded.
  }
}

export function systemPrefersDark(): boolean {
  return window.matchMedia(DARK_SCHEME_QUERY).matches
}

export function resolveTheme(preference: ThemePreference, prefersDark: boolean): ResolvedTheme {
  if (preference !== 'system') return preference
  return prefersDark ? 'dark' : 'light'
}

/** Puts the theme on `<html>`: the class for our CSS, `color-scheme` for native controls. */
export function applyTheme(theme: ResolvedTheme, root: HTMLElement = document.documentElement) {
  root.classList.toggle(DARK_CLASS, theme === 'dark')
  root.style.colorScheme = theme
}
