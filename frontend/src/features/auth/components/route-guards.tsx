import { Navigate, Outlet, useLocation } from 'react-router'

import { SETUP_PATH } from '@/features/setup/setup-paths'

import { useAuth } from '../hooks/use-auth'
import { getReturnPath, LOGIN_PATH, toReturnState } from '../return-path'
import { SessionError, SessionLoading } from './session-states'

/** Layout route for signed-in pages: anyone else is sent to /login and brought back afterwards. */
export function RequireAuth() {
  const { status, refetch } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <SessionLoading />
  if (status === 'error') return <SessionError onRetry={refetch} />
  if (status === 'unauthenticated') {
    return <Navigate to={LOGIN_PATH} replace state={toReturnState(location)} />
  }
  return <Outlet />
}

/**
 * Layout route for /login and /register: a signed-in user goes to the page they came for.
 * This is also what moves the user on after a successful login or registration. If the session
 * check failed, the form still renders: submitting it reports the error itself.
 */
export function GuestOnly() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <SessionLoading />
  if (status === 'authenticated') {
    return <Navigate to={getReturnPath(location.state)} replace />
  }
  return <Outlet />
}

/**
 * Layout route for the app proper: someone who has not done the first-time setup yet is sent
 * there first, and brought back to the page they came for afterwards (an invite link, say).
 * It sits below `RequireAuth`, so the user is known by now.
 */
export function RequireSetupDone() {
  const { user } = useAuth()
  const location = useLocation()

  if (user?.needs_setup) {
    return <Navigate to={SETUP_PATH} replace state={toReturnState(location)} />
  }
  return <Outlet />
}
