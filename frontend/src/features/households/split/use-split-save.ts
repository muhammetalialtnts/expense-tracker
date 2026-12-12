import { useCreateTransaction, useUpdateTransaction } from '@/features/transactions/api'

import { useRemoveSplit, useSaveSplit } from '../split-api'
import { type SaveRequest, saveTransactionWithSplit } from './split-save'

/** Saves a transaction and its split in the right order, refreshing what each call changes. */
export function useSplitSave() {
  const createTransaction = useCreateTransaction()
  const updateTransaction = useUpdateTransaction()
  const saveSplit = useSaveSplit()
  const removeSplit = useRemoveSplit()

  return (request: SaveRequest) =>
    saveTransactionWithSplit(request, {
      createTransaction: (body) => createTransaction.mutateAsync(body),
      updateTransaction: (id, body) => updateTransaction.mutateAsync({ id, body }),
      saveSplit: (transactionId, body) => saveSplit.mutateAsync({ transactionId, body }),
      removeSplit: (transactionId) => removeSplit.mutateAsync(transactionId),
    })
}
