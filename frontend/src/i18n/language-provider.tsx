import { Fragment, type ReactNode, useEffect, useLayoutEffect, useMemo, useState } from 'react'

import { getActiveLanguage, setActiveLanguage } from './current'
import { isLanguage, type Language, LANGUAGE_STORAGE_KEY, storeLanguage } from './language'
import { LanguageContext, type LanguageContextValue } from './language-context'
import { MESSAGES } from './messages'

/**
 * Holds the language choice and keeps `<html lang>` in sync. The children are keyed by language,
 * so a switch re-renders everything, including text built by helpers outside React. Other tabs
 * pick up a change through the `storage` event.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState(getActiveLanguage)

  useLayoutEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== LANGUAGE_STORAGE_KEY || !isLanguage(event.newValue)) return
      setActiveLanguage(event.newValue)
      setLanguageState(event.newValue)
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      messages: MESSAGES[language],
      setLanguage: (next: Language) => {
        storeLanguage(next)
        // Before the state update, so helpers read the new language during the re-render.
        setActiveLanguage(next)
        setLanguageState(next)
      },
    }),
    [language],
  )

  return (
    <LanguageContext value={value}>
      <Fragment key={language}>{children}</Fragment>
    </LanguageContext>
  )
}
