import { useMeQuery, type User } from '../api'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error'

export interface AuthState {
  status: AuthStatus
  /** The signed-in user; only set when `status` is `'authenticated'`. */
  user: User | null
  /** Re-ask the server who is signed in (e.g. after a network error). */
  refetch: () => void
}

/** Who is signed in, backed by the `GET /auth/me` query. */
export function useAuth(): AuthState {
  const { data, isPending, isError, refetch } = useMeQuery()
  const retry = () => {
    void refetch()
  }

  if (isPending) return { status: 'loading', user: null, refetch: retry }
  // Keep a known user signed in when a background refetch fails (e.g. a flaky connection).
  if (data) return { status: 'authenticated', user: data, refetch: retry }
  if (isError) return { status: 'error', user: null, refetch: retry }
  return { status: 'unauthenticated', user: null, refetch: retry }
}
