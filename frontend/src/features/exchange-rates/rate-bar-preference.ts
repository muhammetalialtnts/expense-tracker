import { createStoredPreference } from '@/lib/stored-preference'

/**
 * Whether the rate bar is shown. Per browser, like the theme and the language. Shown until someone
 * closes it. The bar and the switch in Settings both read it here, so they always agree.
 */
export const RATE_BAR_STORAGE_KEY = 'expense-tracker-rate-bar'
const HIDDEN = 'hidden'
const VISIBLE = 'visible'

type RateBarState = typeof HIDDEN | typeof VISIBLE

const preference = createStoredPreference<RateBarState>({
  key: RATE_BAR_STORAGE_KEY,
  defaultValue: VISIBLE,
  isValid: (stored): stored is RateBarState => stored === HIDDEN || stored === VISIBLE,
})

export function setRateBarVisible(next: boolean): void {
  preference.set(next ? VISIBLE : HIDDEN)
}

export function useRateBarVisible(): boolean {
  return preference.use() !== HIDDEN
}
