import { useQuery } from '@tanstack/react-query'

import { statsQueryKey } from '@/features/dashboard/api'
import { apiClient, unwrap } from '@/lib/api-client'

import type { ReportFilters } from './report-filters'

/** Totals per top-level category; under the stats key, so new transactions refresh it. */
export function useCategoryBreakdown(filters: ReportFilters, convert: boolean) {
  return useQuery({
    queryKey: [...statsQueryKey, 'by-category', 'report', filters, { convert }],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/stats/by-category', {
          params: {
            query: {
              date_from: filters.dateFrom,
              date_to: filters.dateTo,
              currency: filters.currency,
              kind: filters.kind,
              convert,
            },
          },
        }),
      ),
  })
}
