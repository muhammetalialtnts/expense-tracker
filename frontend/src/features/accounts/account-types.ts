import { Banknote, CreditCard, Landmark, type LucideIcon, PiggyBank, Wallet } from 'lucide-react'

import type { AccountType } from './api'

interface AccountTypeInfo {
  label: string
  icon: LucideIcon
}

/** Every type the API accepts, in the order the form lists them. */
export const ACCOUNT_TYPES = [
  'bank',
  'cash',
  'credit_card',
  'savings',
  'other',
] as const satisfies readonly AccountType[]

export const ACCOUNT_TYPE_INFO: Record<AccountType, AccountTypeInfo> = {
  bank: { label: 'Bank account', icon: Landmark },
  cash: { label: 'Cash', icon: Banknote },
  credit_card: { label: 'Credit card', icon: CreditCard },
  savings: { label: 'Savings', icon: PiggyBank },
  other: { label: 'Other', icon: Wallet },
}

export const ACCOUNT_TYPE_OPTIONS = ACCOUNT_TYPES.map((type) => ({
  value: type,
  label: ACCOUNT_TYPE_INFO[type].label,
}))
