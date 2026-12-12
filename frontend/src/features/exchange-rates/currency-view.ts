import { type Account, useAccounts } from '@/features/accounts/api'
import { createStoredPreference } from '@/lib/stored-preference'

/**
 * How money is shown on the dashboard, the reports and the subscriptions: each currency on its own
 * (`separate`, what the numbers really are), or everything as one approximate total in the default
 * currency (`converted`). One choice for all three pages, saved in this browser.
 */
export const CURRENCY_VIEW_STORAGE_KEY = 'expense-tracker-currency-view'
export const CURRENCY_VIEWS = ['separate', 'converted'] as const
export type CurrencyView = (typeof CURRENCY_VIEWS)[number]

const DEFAULT_VIEW: CurrencyView = 'separate'

const preference = createStoredPreference<CurrencyView>({
  key: CURRENCY_VIEW_STORAGE_KEY,
  defaultValue: DEFAULT_VIEW,
  isValid: (stored): stored is CurrencyView =>
    (CURRENCY_VIEWS as readonly string[]).includes(stored),
})

export const setCurrencyView = preference.set

/** Money can only be in another currency than the default if an account is (archived ones too). */
export function hasOtherCurrency(accounts: readonly Account[], defaultCurrency: string): boolean {
  return accounts.some((account) => account.currency !== defaultCurrency)
}

interface CurrencyViewState {
  /** What the pages should show. Always `separate` when there is nothing to convert. */
  view: CurrencyView
  isConverted: boolean
  /** Whether the switch is worth showing. */
  canSwitch: boolean
}

/**
 * The shared choice. With every account in the default currency a total "in one currency" is the
 * same as the separate one, so the switch is hidden and the view is `separate`. This reads the
 * accounts list, which other pages load anyway (one cached request), instead of asking the API.
 * If that list cannot be loaded the switch stays available.
 */
export function useCurrencyView(defaultCurrency: string): CurrencyViewState {
  const stored = preference.use()
  const accounts = useAccounts(true)

  if (accounts.isPending)
    return { view: stored, isConverted: stored === 'converted', canSwitch: false }
  const canSwitch = !accounts.data || hasOtherCurrency(accounts.data.data, defaultCurrency)
  const view = canSwitch ? stored : DEFAULT_VIEW
  return { view, isConverted: view === 'converted', canSwitch }
}
