import type { Locale } from 'react-day-picker'
import { enUS, tr } from 'react-day-picker/locale'

import type { Language } from './language'
import { useLanguage } from './language-context'

const CALENDAR_LOCALES: Record<Language, Locale> = { en: enUS, tr }

/** Month and weekday names, and the first day of the week, for date pickers. */
export function useCalendarLocale(): Locale {
  return CALENDAR_LOCALES[useLanguage().language]
}
