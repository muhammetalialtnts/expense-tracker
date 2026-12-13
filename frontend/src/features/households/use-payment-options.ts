import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { getAccountOptions, getCategoryOptions } from '@/features/transactions/transaction-form'

/** The person's own accounts a payment in `currency` can use, and their expense categories. */
export function usePaymentOptions(currency: string) {
  const accounts = useAccounts(false)
  const categories = useCategories()
  return {
    isError: accounts.isError || categories.isError,
    isPending: accounts.isPending || categories.isPending,
    accountOptions: getAccountOptions(
      (accounts.data?.data ?? []).filter((account) => account.currency === currency),
    ),
    categoryOptions: getCategoryOptions(categories.data ?? [], 'expense'),
    retry: () => {
      void accounts.refetch()
      void categories.refetch()
    },
  }
}
