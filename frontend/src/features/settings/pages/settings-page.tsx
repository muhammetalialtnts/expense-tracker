import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AiSettingsCard } from '@/features/ai/components/ai-settings-card'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { EmailSettingsCard } from '@/features/email-settings/components/email-settings-card'
import { RateBarSwitch } from '@/features/exchange-rates/components/rate-bar-switch'

import { ChangePasswordForm } from '../components/change-password-form'
import { DeleteAccountDialog } from '../components/delete-account-dialog'
import { LanguageSelect } from '../components/language-select'
import { ProfileForm } from '../components/profile-form'
import { useMessages } from '@/i18n/language-context'

/** Language, rate bar, AI features, emails, profile, password and account deletion. `RequireAuth` guarantees a signed-in user here. */
export function SettingsPage() {
  const { user } = useAuth()
  const { exchangeRates, settings } = useMessages()
  if (!user) return null

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{settings.title}</h1>
        <p className="text-muted-foreground">{settings.description}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{settings.language.title}</CardTitle>
          <CardDescription>{settings.language.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <LanguageSelect />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{exchangeRates.title}</CardTitle>
          <CardDescription>{exchangeRates.setting.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <RateBarSwitch />
        </CardContent>
      </Card>
      <AiSettingsCard />
      <EmailSettingsCard email={user.email} />
      <Card>
        <CardHeader>
          <CardTitle>{settings.profile.title}</CardTitle>
          <CardDescription>{settings.profile.signedInAs(user.email)}</CardDescription>
        </CardHeader>
        <CardContent>
          {/* Keyed by user id so a different account never sees the previous form state. */}
          <ProfileForm key={user.id} user={user} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{settings.password.title}</CardTitle>
          <CardDescription>{settings.password.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle>{settings.deleteAccount.title}</CardTitle>
          <CardDescription>{settings.deleteAccount.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteAccountDialog />
        </CardContent>
      </Card>
    </div>
  )
}
