import { createContext, useContext } from 'react'

import type { Language } from './language'
import type { Messages } from './messages'

export interface LanguageContextValue {
  language: Language
  messages: Messages
  setLanguage: (language: Language) => void
}

export const LanguageContext = createContext<LanguageContextValue | null>(null)

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguage must be used inside <LanguageProvider>')
  return context
}

/** Every interface text in the active language. */
export function useMessages(): Messages {
  return useLanguage().messages
}
