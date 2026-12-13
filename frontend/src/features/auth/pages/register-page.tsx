import { Link, useLocation } from 'react-router'

import { AuthCard } from '../components/auth-card'
import { RegisterForm } from '../components/register-form'
import { getReturnPath, LOGIN_PATH, type ReturnState } from '../return-path'
import { useMessages } from '@/i18n/language-context'

export function RegisterPage() {
  const location = useLocation()
  const { intro, register } = useMessages().auth

  return (
    <AuthCard
      intro={intro}
      title={register.title}
      description={register.description}
      footer={
        <p>
          {register.haveAccount}{' '}
          <Link
            to={LOGIN_PATH}
            state={{ from: getReturnPath(location.state) } satisfies ReturnState}
            className="font-medium text-foreground underline underline-offset-4"
          >
            {register.signInLink}
          </Link>
        </p>
      }
    >
      <RegisterForm />
    </AuthCard>
  )
}
