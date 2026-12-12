/** What the steps let the user edit before it is saved. Language and theme apply right away. */
/** What the steps show, kept in the history entry too so it outlives a language change. */
export interface SetupDrafts {
  currency: string
  timeZone: string
}

export interface StepViewProps {
  drafts: SetupDrafts
  onChange: (changes: Partial<SetupDrafts>) => void
}

export function isSetupDrafts(value: unknown): value is SetupDrafts {
  return (
    typeof value === 'object' &&
    value !== null &&
    'currency' in value &&
    typeof value.currency === 'string' &&
    'timeZone' in value &&
    typeof value.timeZone === 'string'
  )
}
