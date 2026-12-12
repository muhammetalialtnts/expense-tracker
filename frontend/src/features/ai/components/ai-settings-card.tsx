import { useId } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useMessages } from '@/i18n/language-context'

import { type AiStatus, useAiStatus, useSetAiEnabled } from '../api'
import { aiErrorText } from '../ai-errors'

function AiSwitch({ status }: { status: AiStatus }) {
  const id = useId()
  const descriptionId = `${id}-description`
  const messages = useMessages()
  const { setting } = messages.ai
  const setEnabled = useSetAiEnabled()

  function change(isEnabled: boolean) {
    setEnabled.mutate(isEnabled, {
      onError: (error) => toast.error(aiErrorText(error, messages)),
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Read before switching on: it is what the user agrees to. */}
      <div id={descriptionId} className="flex flex-col gap-2 text-sm text-muted-foreground">
        <p>{setting.consent}</p>
        <p>{setting.mistakes}</p>
      </div>
      <Field orientation="horizontal">
        <Switch
          id={id}
          checked={setEnabled.isPending ? setEnabled.variables : status.is_enabled}
          disabled={setEnabled.isPending}
          onCheckedChange={change}
          aria-describedby={descriptionId}
        />
        <FieldContent>
          <FieldLabel htmlFor={id}>{setting.label}</FieldLabel>
          <FieldDescription>
            {status.is_enabled
              ? setting.usage(String(status.used_today), String(status.daily_limit))
              : setting.hint}
          </FieldDescription>
        </FieldContent>
      </Field>
    </div>
  )
}

/** The switch for AI features. There is nothing to show on a server without them, except the way
 * out for someone who had turned them on. */
export function AiSettingsCard() {
  const { data: status, isError, refetch } = useAiStatus()
  const { ai, common } = useMessages()
  if (status && !status.is_available && !status.is_enabled) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle>{ai.setting.title}</CardTitle>
        <CardDescription>{ai.setting.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {status ? (
          <AiSwitch status={status} />
        ) : isError ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <p>{ai.setting.loadFailed}</p>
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
