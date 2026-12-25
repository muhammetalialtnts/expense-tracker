import { useId } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useIsAiOn } from '@/features/ai/api'
import { useLanguage, useMessages } from '@/i18n/language-context'

import {
  type EmailSettings,
  useEmailSettings,
  useResendConfirmation,
  useSetAiExplanations,
  useSetEmailEnabled,
} from '../api'
import { emailErrorText } from '../email-errors'

function WaitingForConfirmation({ email }: { email: string }) {
  const messages = useMessages()
  const { setting } = messages.emailSettings
  const resend = useResendConfirmation()

  return (
    <div className="flex flex-col items-start gap-3 text-sm">
      <p role="status">{setting.waiting(email)}</p>
      <Button
        variant="outline"
        size="sm"
        disabled={resend.isPending}
        onClick={() => {
          resend.mutate(undefined, {
            onSuccess: () => toast.success(setting.resent),
            onError: (error) => toast.error(emailErrorText(error, messages)),
          })
        }}
      >
        {setting.resend}
      </Button>
    </div>
  )
}

/** Its own switch, because it sends expenses to the AI provider without being asked each time. */
function AiExplanationsSwitch({ settings }: { settings: EmailSettings }) {
  const id = useId()
  const descriptionId = `${id}-description`
  const { language, messages } = useLanguage()
  const { ai } = messages.emailSettings.setting
  const setExplanations = useSetAiExplanations(language)

  return (
    <div className="flex flex-col gap-4 border-t pt-4">
      <p id={descriptionId} className="text-sm text-muted-foreground">
        {ai.privacy}
      </p>
      <Field orientation="horizontal">
        <Switch
          id={id}
          checked={
            setExplanations.isPending ? setExplanations.variables : settings.has_ai_explanations
          }
          disabled={setExplanations.isPending}
          onCheckedChange={(hasExplanations) => {
            setExplanations.mutate(hasExplanations, {
              onError: (error) => toast.error(emailErrorText(error, messages)),
            })
          }}
          aria-describedby={descriptionId}
        />
        <FieldContent>
          <FieldLabel htmlFor={id}>{ai.label}</FieldLabel>
          <FieldDescription>{ai.hint}</FieldDescription>
        </FieldContent>
      </Field>
    </div>
  )
}

function EmailSwitch({ settings, email }: { settings: EmailSettings; email: string }) {
  const id = useId()
  const descriptionId = `${id}-description`
  const { language, messages } = useLanguage()
  const { setting } = messages.emailSettings
  const setEnabled = useSetEmailEnabled(language)
  const isAiOn = useIsAiOn()
  const isOn = settings.is_enabled && settings.is_confirmed

  return (
    <div className="flex flex-col gap-4">
      <p id={descriptionId} className="text-sm text-muted-foreground">
        {setting.privacy}
      </p>
      <Field orientation="horizontal">
        <Switch
          id={id}
          checked={setEnabled.isPending ? setEnabled.variables : settings.is_enabled}
          disabled={setEnabled.isPending}
          onCheckedChange={(isEnabled) => {
            setEnabled.mutate(isEnabled, {
              onError: (error) => toast.error(emailErrorText(error, messages)),
            })
          }}
          aria-describedby={descriptionId}
        />
        <FieldContent>
          <FieldLabel htmlFor={id}>{setting.label}</FieldLabel>
          <FieldDescription>{isOn ? setting.confirmed(email) : setting.hint}</FieldDescription>
        </FieldContent>
      </Field>
      {settings.is_enabled && !settings.is_confirmed ? (
        <WaitingForConfirmation email={email} />
      ) : null}
      {settings.is_enabled && isAiOn ? <AiExplanationsSwitch settings={settings} /> : null}
    </div>
  )
}

/** The switch for notifications by email. Hidden on a server that can't send any, except for
 * someone who had turned them on. */
export function EmailSettingsCard({ email }: { email: string }) {
  const { data: settings, isError, refetch } = useEmailSettings()
  const { common, emailSettings } = useMessages()
  if (settings && !settings.is_available && !settings.is_enabled) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle>{emailSettings.setting.title}</CardTitle>
        <CardDescription>{emailSettings.setting.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {settings ? (
          <EmailSwitch settings={settings} email={email} />
        ) : isError ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <p>{emailSettings.setting.loadFailed}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {common.tryAgain}
            </Button>
          </div>
        ) : (
          <Skeleton className="h-16" />
        )}
      </CardContent>
    </Card>
  )
}
