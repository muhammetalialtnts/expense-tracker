import { useId } from 'react'

import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { useMessages } from '@/i18n/language-context'

import { setRateBarVisible, useRateBarVisible } from '../rate-bar-preference'

/** Shows or hides the rate bar right away; there is nothing to save. */
export function RateBarSwitch() {
  const id = useId()
  const descriptionId = `${id}-description`
  const { exchangeRates } = useMessages()
  const isVisible = useRateBarVisible()

  return (
    <Field orientation="horizontal">
      <Switch
        id={id}
        checked={isVisible}
        onCheckedChange={setRateBarVisible}
        aria-describedby={descriptionId}
      />
      <FieldContent>
        <FieldLabel htmlFor={id}>{exchangeRates.setting.label}</FieldLabel>
        <FieldDescription id={descriptionId}>{exchangeRates.setting.hint}</FieldDescription>
      </FieldContent>
    </Field>
  )
}
