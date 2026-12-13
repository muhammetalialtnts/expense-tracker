import { useId, useMemo } from 'react'

import { Combobox } from '@/components/form/combobox'
import { useTheme } from '@/components/theme/theme-context'
import { Field, FieldContent, FieldLabel, FieldTitle } from '@/components/ui/field'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { getTimeZoneOptions } from '@/features/settings/profile-form-helpers'
import { LanguageSelect } from '@/features/settings/components/language-select'
import { useMessages } from '@/i18n/language-context'
import { getCurrencyOptions } from '@/lib/currencies'
import { isThemePreference, THEME_PREFERENCES } from '@/lib/theme'

import type { StepViewProps } from '../step-types'

export function LanguageStep() {
  return <LanguageSelect />
}

export function CurrencyStep({ drafts, onChange }: StepViewProps) {
  const id = useId()
  const { profile } = useMessages().settings
  const options = useMemo(() => getCurrencyOptions(), [])

  return (
    <Field>
      <FieldLabel htmlFor={id}>{profile.defaultCurrency}</FieldLabel>
      <Combobox
        id={id}
        value={drafts.currency}
        onValueChange={(currency) => {
          onChange({ currency })
        }}
        options={options}
        searchPlaceholder={profile.searchCurrencies}
        emptyMessage={profile.noCurrency}
      />
    </Field>
  )
}

export function TimeZoneStep({ drafts, onChange }: StepViewProps) {
  const id = useId()
  const { profile } = useMessages().settings
  const options = useMemo(() => getTimeZoneOptions(drafts.timeZone), [drafts.timeZone])

  return (
    <Field>
      <FieldLabel htmlFor={id}>{profile.timeZone}</FieldLabel>
      <Combobox
        id={id}
        value={drafts.timeZone}
        onValueChange={(timeZone) => {
          onChange({ timeZone })
        }}
        options={options}
        searchPlaceholder={profile.searchTimeZones}
        emptyMessage={profile.noTimeZone}
      />
    </Field>
  )
}

/** Light, dark or system, applied at once like the header's theme menu. */
export function ThemeStep() {
  const groupId = useId()
  const { preference, setPreference } = useTheme()
  const { shell, setup } = useMessages()

  return (
    <RadioGroup
      aria-label={setup.steps.theme.title}
      value={preference}
      onValueChange={(value) => {
        if (isThemePreference(value)) setPreference(value)
      }}
    >
      {THEME_PREFERENCES.map((option) => {
        const optionId = `${groupId}-${option}`
        return (
          <FieldLabel key={option} htmlFor={optionId}>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>{shell.theme[option]}</FieldTitle>
              </FieldContent>
              <RadioGroupItem id={optionId} value={option} />
            </Field>
          </FieldLabel>
        )
      })}
    </RadioGroup>
  )
}

/** What to do first. The settings come next; the rest is in the app. */
export function WelcomeStep() {
  const { firstSteps } = useMessages().setup
  return (
    <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm marker:text-muted-foreground">
      {firstSteps.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  )
}
