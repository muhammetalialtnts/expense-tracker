import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { useLogoutMutation } from '../api'
import { LOGIN_PATH } from '../return-path'

/** End the session, forget cached data and go to /login. */
export function useLogout() {
  const mutation = useLogoutMutation()
  const navigate = useNavigate()

  // mutateAsync rather than mutate callbacks: those are skipped once the menu unmounts, which
  // happens as soon as the guard sees the user is gone.
  const logout = async () => {
    try {
      await mutation.mutateAsync()
    } catch {
      toast.error('Could not sign out. Please try again.')
      return
    }
    await navigate(LOGIN_PATH, { replace: true })
  }

  return { logout, isPending: mutation.isPending }
}
