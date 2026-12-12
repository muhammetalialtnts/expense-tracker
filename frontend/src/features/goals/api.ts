import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type Goal = components['schemas']['GoalRead']
export type GoalCreate = components['schemas']['GoalCreate']
export type GoalUpdate = components['schemas']['GoalUpdate']
export type GoalEntry = components['schemas']['EntryRead']
export type GoalEntryCreate = components['schemas']['EntryCreate']

export const goalsQueryKey = ['goals'] as const

/** The API's largest page. */
const PAGE_SIZE = 100

/** Every goal (all pages), soonest target date first. */
async function fetchGoals(): Promise<Goal[]> {
  const goals: Goal[] = []
  for (let page = 1; ; page += 1) {
    const result = await unwrap(
      apiClient.GET('/api/v1/savings-goals', {
        params: { query: { page, page_size: PAGE_SIZE } },
      }),
    )
    goals.push(...result.data)
    if (goals.length >= result.meta.total || result.data.length === 0) return goals
  }
}

async function fetchEntries(goalId: string): Promise<GoalEntry[]> {
  const entries: GoalEntry[] = []
  for (let page = 1; ; page += 1) {
    const result = await unwrap(
      apiClient.GET('/api/v1/savings-goals/{goal_id}/entries', {
        params: { path: { goal_id: goalId }, query: { page, page_size: PAGE_SIZE } },
      }),
    )
    entries.push(...result.data)
    if (entries.length >= result.meta.total || result.data.length === 0) return entries
  }
}

export function useGoals() {
  return useQuery({ queryKey: goalsQueryKey, queryFn: fetchGoals })
}

/** The money put into and taken out of one goal, newest first. */
export function useGoalEntries(goalId: string) {
  return useQuery({
    queryKey: [...goalsQueryKey, goalId, 'entries'],
    queryFn: () => fetchEntries(goalId),
  })
}

/** Entries change a goal's saved amount, so goals and entries are always refreshed together. */
function useInvalidateGoals() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: goalsQueryKey })
}

export function useCreateGoal() {
  const invalidate = useInvalidateGoals()
  return useMutation({
    mutationFn: (body: GoalCreate) => unwrap(apiClient.POST('/api/v1/savings-goals', { body })),
    onSuccess: invalidate,
  })
}

interface UpdateGoalArgs {
  id: string
  body: GoalUpdate
}

export function useUpdateGoal() {
  const invalidate = useInvalidateGoals()
  return useMutation({
    mutationFn: ({ id, body }: UpdateGoalArgs) =>
      unwrap(
        apiClient.PATCH('/api/v1/savings-goals/{goal_id}', {
          params: { path: { goal_id: id } },
          body,
        }),
      ),
    onSuccess: invalidate,
  })
}

export function useDeleteGoal() {
  const invalidate = useInvalidateGoals()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        apiClient.DELETE('/api/v1/savings-goals/{goal_id}', {
          params: { path: { goal_id: id } },
        }),
      ),
    onSuccess: invalidate,
  })
}

interface AddEntryArgs {
  goalId: string
  body: GoalEntryCreate
}

export function useAddGoalEntry() {
  const invalidate = useInvalidateGoals()
  return useMutation({
    mutationFn: ({ goalId, body }: AddEntryArgs) =>
      unwrap(
        apiClient.POST('/api/v1/savings-goals/{goal_id}/entries', {
          params: { path: { goal_id: goalId } },
          body,
        }),
      ),
    onSuccess: invalidate,
  })
}

interface DeleteEntryArgs {
  goalId: string
  entryId: string
}

export function useDeleteGoalEntry() {
  const invalidate = useInvalidateGoals()
  return useMutation({
    mutationFn: ({ goalId, entryId }: DeleteEntryArgs) =>
      unwrap(
        apiClient.DELETE('/api/v1/savings-goals/{goal_id}/entries/{entry_id}', {
          params: { path: { goal_id: goalId, entry_id: entryId } },
        }),
      ),
    onSuccess: invalidate,
  })
}
