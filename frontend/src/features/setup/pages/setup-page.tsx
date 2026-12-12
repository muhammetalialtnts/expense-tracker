import { Navigate, useLocation } from 'react-router'

import { useAuth } from '@/features/auth/hooks/use-auth'
import { getReturnPath } from '@/features/auth/return-path'

import { SetupWizard } from '../components/setup-wizard'

/**
 * First-time setup, outside the app layout like the sign-in pages. Anyone whose setup is done
 * (including right after finishing it) goes on to the page they first asked for, else the
 * dashboard.
 */
export function SetupPage() {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) return null
  if (!user.needs_setup) return <Navigate to={getReturnPath(location.state)} replace />
  return <SetupWizard user={user} />
}
