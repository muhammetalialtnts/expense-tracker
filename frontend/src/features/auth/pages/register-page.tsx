import { Link, useLocation } from 'react-router'

import { AuthCard } from '../components/auth-card'
import { RegisterForm } from '../components/register-form'
import { getReturnPath, LOGIN_PATH, type ReturnState } from '../return-path'

export function RegisterPage() {
  const location = useLocation()

  return (
    <AuthCard
      title="Create an account"
      description="Start tracking your expenses in a minute."
      footer={
        <p>
          Already have an account?{' '}
          <Link
            to={LOGIN_PATH}
            state={{ from: getReturnPath(location.state) } satisfies ReturnState}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <RegisterForm />
    </AuthCard>
  )
}
