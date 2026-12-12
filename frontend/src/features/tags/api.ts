import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type Tag = components['schemas']['TagRead']

export const tagsQueryKey = ['tags'] as const
/** Transactions show their tags' names, so they are reloaded when a tag changes. */
const transactionsQueryKey = ['transactions'] as const

/** The API's largest page. */
const TAGS_PAGE_SIZE = 100

/** Every tag of the user (all pages), sorted by name. */
async function fetchAllTags(): Promise<Tag[]> {
  const tags: Tag[] = []
  for (let page = 1; ; page += 1) {
    const result = await unwrap(
      apiClient.GET('/api/v1/tags', { params: { query: { page, page_size: TAGS_PAGE_SIZE } } }),
    )
    tags.push(...result.data)
    if (tags.length >= result.meta.total || result.data.length === 0) return tags
  }
}

export function useTags() {
  return useQuery({ queryKey: tagsQueryKey, queryFn: fetchAllTags })
}

export function useCreateTag() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => unwrap(apiClient.POST('/api/v1/tags', { body: { name } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tagsQueryKey }),
  })
}

interface RenameTagArgs {
  id: string
  name: string
}

export function useRenameTag() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, name }: RenameTagArgs) =>
      unwrap(
        apiClient.PATCH('/api/v1/tags/{tag_id}', {
          params: { path: { tag_id: id } },
          body: { name },
        }),
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: tagsQueryKey }),
        queryClient.invalidateQueries({ queryKey: transactionsQueryKey }),
      ]),
  })
}

/** Removes the tag from its transactions; the transactions are kept. */
export function useDeleteTag() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(apiClient.DELETE('/api/v1/tags/{tag_id}', { params: { path: { tag_id: id } } })),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: tagsQueryKey }),
        queryClient.invalidateQueries({ queryKey: transactionsQueryKey }),
      ]),
  })
}
