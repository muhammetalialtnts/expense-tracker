/** What the steps let the user edit before it is saved. Language and theme apply right away. */
export interface SetupDrafts {
  currency: string
  timeZone: string
}

export interface StepViewProps {
  drafts: SetupDrafts
  onChange: (changes: Partial<SetupDrafts>) => void
}
