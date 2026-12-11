import { LANGUAGE_LOCALES, type Language, readInitialLanguage } from './language'
import { type Messages, MESSAGES } from './messages'

/**
 * The active language, readable outside React. Formatting helpers (money, dates) and form schemas
 * run outside components, so they read it here at call time. `LanguageProvider` changes it and
 * re-renders the app, so those helpers are always called again with the new language.
 */
let activeLanguage: Language = readInitialLanguage()

export function getActiveLanguage(): Language {
  return activeLanguage
}

export function setActiveLanguage(language: Language): void {
  activeLanguage = language
}

export function currentMessages(): Messages {
  return MESSAGES[activeLanguage]
}

/** Locale for `Intl` formatting in the active language. */
export function currentLocale(): string {
  return LANGUAGE_LOCALES[activeLanguage]
}

/** Zod `error` option that reads the message when a value is checked, in the active language. */
export function localized(pick: (messages: Messages) => string): { error: () => string } {
  return { error: () => pick(currentMessages()) }
}
