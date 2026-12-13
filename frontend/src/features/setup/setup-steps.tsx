import type { ComponentType } from 'react'

import type { ProfileUpdate } from '@/features/settings/api'

import {
  CurrencyStep,
  LanguageStep,
  ThemeStep,
  TimeZoneStep,
  WelcomeStep,
} from './components/step-views'
import type { SetupDrafts, StepViewProps } from './step-types'

interface SetupStep {
  id: string
  View: ComponentType<StepViewProps>
  /** What Next saves to the account; `null` for steps that apply their change right away. */
  changes: (drafts: SetupDrafts) => ProfileUpdate | null
}

/**
 * The steps in order. The first only welcomes and is not counted. To add one, add its text under `setup.steps` in
 * `messages.ts`, its view in `components/step-views.tsx`, and an entry here.
 */
export const SETUP_STEPS = [
  { id: 'welcome', View: WelcomeStep, changes: () => null },
  { id: 'language', View: LanguageStep, changes: () => null },
  {
    id: 'currency',
    View: CurrencyStep,
    changes: (drafts) => ({ default_currency: drafts.currency }),
  },
  { id: 'timezone', View: TimeZoneStep, changes: (drafts) => ({ timezone: drafts.timeZone }) },
  { id: 'theme', View: ThemeStep, changes: () => null },
] as const satisfies readonly SetupStep[]

export type SetupStepId = (typeof SETUP_STEPS)[number]['id']

/** The step named in `?step=…`; a missing or unknown name means the first one. */
export function stepIndexFromParam(value: string | null): number {
  const index = SETUP_STEPS.findIndex((step) => step.id === value)
  return Math.max(index, 0)
}

/** The step at a position; an out-of-range position gives the first step. */
export function stepAt(index: number) {
  return SETUP_STEPS[index] ?? SETUP_STEPS[0]
}
