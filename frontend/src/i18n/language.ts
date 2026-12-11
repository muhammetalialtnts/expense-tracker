/**
 * The interface language. People pick English or Turkish in Settings; the choice is kept in
 * localStorage (per browser, like the theme). Until they pick, the browser's language decides.
 */

export const LANGUAGES = ['en', 'tr'] as const
export type Language = (typeof LANGUAGES)[number]

export const LANGUAGE_STORAGE_KEY = 'expense-tracker-language'
export const DEFAULT_LANGUAGE: Language = 'en'

/** Locale for dates, numbers and money in each language. */
export const LANGUAGE_LOCALES: Record<Language, string> = { en: 'en-US', tr: 'tr-TR' }

/** Each language in its own words, so people can find theirs whatever is showing. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', tr: 'Türkçe' }

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value)
}

/** First supported language in the browser's list (`"tr-TR"` → `"tr"`), else English. */
export function detectLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0]
    if (isLanguage(base)) return base
  }
  return DEFAULT_LANGUAGE
}

function browserLanguages(): readonly string[] {
  return navigator.languages.length > 0 ? navigator.languages : [navigator.language]
}

/** The saved choice, or the browser's language when nothing (or something invalid) is saved. */
export function readInitialLanguage(storage: Storage = window.localStorage): Language {
  try {
    const stored = storage.getItem(LANGUAGE_STORAGE_KEY)
    if (isLanguage(stored)) return stored
  } catch {
    // Storage can be blocked (privacy mode, sandboxed iframes); fall back to the browser language.
  }
  return detectLanguage(browserLanguages())
}

export function storeLanguage(language: Language, storage: Storage = window.localStorage): void {
  try {
    storage.setItem(LANGUAGE_STORAGE_KEY, language)
  } catch {
    // Not saving is acceptable: the choice still applies until the page is reloaded.
  }
}
