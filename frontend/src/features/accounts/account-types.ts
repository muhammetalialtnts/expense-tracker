import { Banknote, CreditCard, Landmark, type LucideIcon, PiggyBank, Wallet } from 'lucide-react'

import type { AccountType } from './api'

/** Every type the API accepts, in the order the form lists them. */
export const ACCOUNT_TYPES = [
  'bank',
  'cash',
  'credit_card',
  'savings',
  'other',
] as const satisfies readonly AccountType[]

export const ACCOUNT_TYPE_ICONS: Record<AccountType, LucideIcon> = {
  bank: Landmark,
  cash: Banknote,
  credit_card: CreditCard,
  savings: PiggyBank,
  other: Wallet,
}

/** Labels come from `messages.accounts.types`. */
export function accountTypeOptions(labels: Record<AccountType, string>) {
  return ACCOUNT_TYPES.map((type) => ({ value: type, label: labels[type] }))
}
