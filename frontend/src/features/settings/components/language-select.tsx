import { useId } from 'react'

import { Field, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { isLanguage, LANGUAGE_NAMES, LANGUAGES } from '@/i18n/language'
import { useLanguage } from '@/i18n/language-context'

/** Switches the interface language right away; there is nothing to save. */
export function LanguageSelect() {
  const id = useId()
  const { language, messages, setLanguage } = useLanguage()

  return (
    <Field>
      <FieldLabel htmlFor={id}>{messages.settings.language.label}</FieldLabel>
      <Select
        value={language}
        onValueChange={(value) => {
          if (isLanguage(value)) setLanguage(value)
        }}
      >
        <SelectTrigger id={id} className="w-full sm:w-56">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {LANGUAGES.map((option) => (
            <SelectItem key={option} value={option} lang={option}>
              {LANGUAGE_NAMES[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}
