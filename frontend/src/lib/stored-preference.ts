import { useSyncExternalStore } from 'react'

interface StoredPreferenceOptions<Value extends string> {
  /** The `localStorage` key. */
  key: string
  defaultValue: Value
  /** Anything stored that is not valid falls back to the default. */
  isValid: (stored: string) => stored is Value
}

/**
 * A small choice remembered per browser, like the theme and the language. Every reader (a hook in
 * a component) and every writer share one value here, so screens always agree, also across tabs.
 */
export function createStoredPreference<Value extends string>({
  key,
  defaultValue,
  isValid,
}: StoredPreferenceOptions<Value>) {
  const listeners = new Set<() => void>()

  function readStored(): Value {
    try {
      const stored = window.localStorage.getItem(key)
      return stored !== null && isValid(stored) ? stored : defaultValue
    } catch {
      // Storage can be blocked (privacy mode, sandboxed iframes); fall back to the default.
      return defaultValue
    }
  }

  let current = readStored()

  function update(next: Value) {
    current = next
    listeners.forEach((listener) => {
      listener()
    })
  }

  function set(next: Value): void {
    try {
      window.localStorage.setItem(key, next)
    } catch {
      // Not saving is acceptable: the choice still applies until the page is reloaded.
    }
    update(next)
  }

  function subscribe(listener: () => void): () => void {
    // Other tabs: `key` is null when the whole storage was cleared.
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) update(readStored())
    }
    listeners.add(listener)
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(listener)
      window.removeEventListener('storage', onStorage)
    }
  }

  function use(): Value {
    return useSyncExternalStore(subscribe, () => current)
  }

  return { set, use }
}
