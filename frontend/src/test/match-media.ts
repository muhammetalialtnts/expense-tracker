/**
 * A controllable `matchMedia` for tests about the system colour scheme. `setup.ts` installs a stub
 * that never matches; this one can switch `prefers-color-scheme: dark` on and off and notifies
 * listeners, like a real browser when the OS setting changes.
 */
export function mockSystemColorScheme(initiallyDark: boolean) {
  const original = window.matchMedia.bind(window)
  let isDark = initiallyDark
  const listeners = new Set<(event: MediaQueryListEvent) => void>()

  window.matchMedia = (query: string) =>
    ({
      get matches() {
        return query.includes('prefers-color-scheme: dark') && isDark
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        listeners.add(listener)
      },
      removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        listeners.delete(listener)
      },
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList

  return {
    setDark(next: boolean) {
      isDark = next
      for (const listener of listeners) {
        listener({ matches: next } as MediaQueryListEvent)
      }
    },
    restore() {
      window.matchMedia = original
    },
  }
}
