import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { transactionsQueryKey } from '@/features/transactions/api'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type Receipt = components['schemas']['ReceiptRead']

export const receiptsQueryKey = ['receipts'] as const
const OCTET_STREAM = 'application/octet-stream'

function listKey(transactionId: string) {
  return [...receiptsQueryKey, transactionId] as const
}

export function useReceipts(transactionId: string) {
  return useQuery({
    queryKey: listKey(transactionId),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/transactions/{transaction_id}/receipts', {
          params: { path: { transaction_id: transactionId } },
        }),
      ),
  })
}

/** The file itself. It needs the session cookie, so it is fetched through the API client and
 * not linked to. Kept only while it is shown: receipts can be large. */
export function useReceiptFile(receipt: Receipt) {
  return useQuery({
    queryKey: [...listKey(receipt.transaction_id), receipt.id, 'file'],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/transactions/{transaction_id}/receipts/{receipt_id}', {
          params: { path: { transaction_id: receipt.transaction_id, receipt_id: receipt.id } },
          parseAs: 'blob',
        }),
      ),
    gcTime: 0,
    staleTime: 0,
  })
}

/** Receipts change the paperclip count in the transactions list. */
function useInvalidateReceipts(transactionId: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: listKey(transactionId) }),
      queryClient.invalidateQueries({ queryKey: transactionsQueryKey }),
    ])
}

interface UploadArgs {
  transactionId: string
  file: File
}

export function useUploadReceipt(transactionId: string) {
  const invalidate = useInvalidateReceipts(transactionId)
  return useMutation({
    mutationFn: ({ transactionId: id, file }: UploadArgs) =>
      unwrap(
        apiClient.POST('/api/v1/transactions/{transaction_id}/receipts', {
          params: { path: { transaction_id: id }, query: { file_name: file.name } },
          // The file is the whole request body. Its generated type is `string` (binary), so the
          // serializer hands over the real file.
          body: '',
          bodySerializer: () => file,
          headers: { 'Content-Type': file.type || OCTET_STREAM },
        }),
      ),
    // Refresh after failures too: a failed upload may still have changed what is stored.
    onSettled: invalidate,
  })
}

export function useDeleteReceipt(transactionId: string) {
  const invalidate = useInvalidateReceipts(transactionId)
  return useMutation({
    mutationFn: (receipt: Receipt) =>
      unwrap(
        apiClient.DELETE('/api/v1/transactions/{transaction_id}/receipts/{receipt_id}', {
          params: { path: { transaction_id: receipt.transaction_id, receipt_id: receipt.id } },
        }),
      ),
    onSettled: invalidate,
  })
}
