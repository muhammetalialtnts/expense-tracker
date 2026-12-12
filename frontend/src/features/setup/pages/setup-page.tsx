import { Navigate } from 'react-router'

import { useAuth } from '@/features/auth/hooks/use-auth'
import { HOME_PATH } from '@/features/auth/return-path'

import { SetupWizard } from '../components/setup-wizard'

/**
 * First-time setup, outside the app layout like the sign-in pages. Anyone whose setup is done
 * (including right after finishing it) goes to the dashboard.
 */
export function SetupPage() {
  const { user } = useAuth()
  if (!user) return null
  if (!user.needs_setup) return <Navigate to={HOME_PATH} replace />
  return <SetupWizard user={user} />
}
