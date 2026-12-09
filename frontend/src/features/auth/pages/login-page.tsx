import { Link, useLocation } from 'react-router'

import { AuthCard } from '../components/auth-card'
import { LoginForm } from '../components/login-form'
import { getReturnPath, REGISTER_PATH, type ReturnState } from '../return-path'

export function LoginPage() {
  const location = useLocation()

  return (
    <AuthCard
      title="Sign in"
      description="Welcome back. Sign in to see your money."
      footer={
        <p>
          New here?{' '}
          {/* Pass the return path along so signing up also lands on the intended page. */}
          <Link
            to={REGISTER_PATH}
            state={{ from: getReturnPath(location.state) } satisfies ReturnState}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Create an account
          </Link>
        </p>
      }
    >
      <LoginForm />
    </AuthCard>
  )
}
