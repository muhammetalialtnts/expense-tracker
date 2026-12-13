import { useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { AuthCard } from '@/features/auth/components/auth-card'
import { getReturnPath } from '@/features/auth/return-path'
import type { User } from '@/features/auth/api'
import { useUpdateProfile } from '@/features/settings/api'
import { useMessages } from '@/i18n/language-context'

import { useCompleteSetup } from '../api'
import { STEP_PARAM } from '../setup-paths'
import { SETUP_STEPS, stepAt, stepIndexFromParam } from '../setup-steps'
import { isSetupDrafts, type SetupDrafts } from '../step-types'
import { guessForUser } from '../browser-guess'

interface SetupWizardProps {
  user: User
}

/**
 * One setup question at a time. The current step lives in the URL (`?step=`) and the choices so far
 * in its history entry, because changing the language remounts the whole app and component state
 * would be lost: without them the guesses would replace what the user had already chosen. Finishing or skipping marks
 * the setup as done on the account; the page then sees that and moves on to the dashboard.
 */
export function SetupWizard({ user }: SetupWizardProps) {
  const { setup } = useMessages()
  const [searchParams, setSearchParams] = useSearchParams()
  const index = stepIndexFromParam(searchParams.get(STEP_PARAM))
  const step = stepAt(index)
  const isWelcome = index === 0
  const isLastStep = index === SETUP_STEPS.length - 1

  const savedState: unknown = useLocation().state
  // Where the person was heading before the setup interrupted them; it rides along in the state.
  const returnPath = getReturnPath(savedState)
  const [drafts, setDrafts] = useState<SetupDrafts>(() =>
    isSetupDrafts(savedState)
      ? { currency: savedState.currency, timeZone: savedState.timeZone }
      : guessForUser(user),
  )
  const [errorMessage, setErrorMessage] = useState<string>()
  const updateProfile = useUpdateProfile()
  const completeSetup = useCompleteSetup()
  const isBusy = updateProfile.isPending || completeSetup.isPending

  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    titleRef.current?.focus()
  }, [index])

  const goToStep = (target: number) => {
    setErrorMessage(undefined)
    setSearchParams({ [STEP_PARAM]: stepAt(target).id }, { state: { ...drafts, from: returnPath } })
  }

  const finish = async () => {
    setErrorMessage(undefined)
    try {
      await completeSetup.mutateAsync()
    } catch {
      setErrorMessage(setup.finishFailed)
    }
  }

  const moveOn = () => {
    if (isLastStep) void finish()
    else goToStep(index + 1)
  }

  const saveAndMoveOn = async () => {
    const changes = step.changes(drafts)
    if (changes !== null) {
      setErrorMessage(undefined)
      try {
        await updateProfile.mutateAsync(changes)
      } catch {
        setErrorMessage(setup.saveFailed)
        return
      }
    }
    moveOn()
  }

  const { View } = step
  const text = setup.steps[step.id]

  return (
    <AuthCard
      eyebrow={isWelcome ? undefined : setup.progress(index, SETUP_STEPS.length - 1)}
      title={text.title}
      description={text.description}
      titleRef={titleRef}
      footer={
        <div className="flex flex-col items-center gap-1 text-center">
          <p>{setup.laterHint}</p>
          <Button
            type="button"
            variant="link"
            className="text-muted-foreground"
            disabled={isBusy}
            onClick={() => void finish()}
          >
            {setup.skipSetup}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <View
          drafts={drafts}
          onChange={(changes) => {
            setDrafts((current) => ({ ...current, ...changes }))
          }}
        />
        <FormError message={errorMessage} />
        <div className="flex items-center gap-2">
          {index > 0 ? (
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => {
                goToStep(index - 1)
              }}
            >
              {setup.back}
            </Button>
          ) : null}
          {isWelcome ? null : (
            <Button
              type="button"
              variant="ghost"
              className="ml-auto"
              disabled={isBusy}
              onClick={moveOn}
            >
              {setup.skip}
            </Button>
          )}
          <Button
            type="button"
            className={isWelcome ? 'w-full' : undefined}
            disabled={isBusy}
            onClick={() => void saveAndMoveOn()}
          >
            {isWelcome ? setup.start : isLastStep ? setup.finish : setup.next}
          </Button>
        </div>
      </div>
    </AuthCard>
  )
}
