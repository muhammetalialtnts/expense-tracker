import { createContext, useContext } from 'react'

import type { ResolvedTheme, ThemePreference } from '@/lib/theme'

export interface ThemeContextValue {
  /** What the person chose: light, dark or follow the system. */
  preference: ThemePreference
  /** What is shown right now ("system" resolved through `prefers-color-scheme`). */
  resolvedTheme: ResolvedTheme
  setPreference: (preference: ThemePreference) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used inside <ThemeProvider>')
  return context
}
