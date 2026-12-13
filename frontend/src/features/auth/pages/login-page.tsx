import { Link, useLocation } from 'react-router'

import { AuthCard } from '../components/auth-card'
import { LoginForm } from '../components/login-form'
import { getReturnPath, REGISTER_PATH, type ReturnState } from '../return-path'
import { useMessages } from '@/i18n/language-context'

export function LoginPage() {
  const location = useLocation()
  const { intro, login } = useMessages().auth

  return (
    <AuthCard
      intro={intro}
      title={login.title}
      description={login.description}
      footer={
        <p>
          {login.newHere}{' '}
          {/* Pass the return path along so signing up also lands on the intended page. */}
          <Link
            to={REGISTER_PATH}
            state={{ from: getReturnPath(location.state) } satisfies ReturnState}
            className="font-medium text-foreground underline underline-offset-4"
          >
            {login.createAccountLink}
          </Link>
        </p>
      }
    >
      <LoginForm />
    </AuthCard>
  )
}
