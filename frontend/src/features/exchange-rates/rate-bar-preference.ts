import { useSyncExternalStore } from 'react'

/**
 * Whether the rate bar is shown. Per browser, like the theme and the language. Shown until someone
 * closes it. The bar and the switch in Settings both read it here, so they always agree.
 */
export const RATE_BAR_STORAGE_KEY = 'expense-tracker-rate-bar'
const HIDDEN = 'hidden'
const VISIBLE = 'visible'

const listeners = new Set<() => void>()

function readStored(): boolean {
  try {
    return window.localStorage.getItem(RATE_BAR_STORAGE_KEY) !== HIDDEN
  } catch {
    // Storage can be blocked (privacy mode, sandboxed iframes); fall back to the default.
    return true
  }
}

let isVisible = readStored()

function update(next: boolean) {
  isVisible = next
  listeners.forEach((listener) => {
    listener()
  })
}

export function setRateBarVisible(next: boolean): void {
  try {
    window.localStorage.setItem(RATE_BAR_STORAGE_KEY, next ? VISIBLE : HIDDEN)
  } catch {
    // Not saving is acceptable: the choice still applies until the page is reloaded.
  }
  update(next)
}

function subscribe(listener: () => void): () => void {
  // Other tabs: `key` is null when the whole storage was cleared.
  function onStorage(event: StorageEvent) {
    if (event.key === RATE_BAR_STORAGE_KEY || event.key === null) update(readStored())
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useRateBarVisible(): boolean {
  return useSyncExternalStore(subscribe, () => isVisible)
}
