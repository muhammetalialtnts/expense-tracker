import { useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import type { Account } from '@/features/accounts/api'
import { useMessages } from '@/i18n/language-context'

import { type CatalogueService, useCatalogue } from '../api'
import { ServicePicker } from './service-picker'
import { SubscriptionForm } from './subscription-form'

const LOADING_ROW_COUNT = 4

type Step = { mode: 'pick' } | { mode: 'form'; service: CatalogueService | null }

const PICK: Step = { mode: 'pick' }

interface SubscriptionDialogProps {
  accounts: readonly Account[]
  /** Today in the user's time zone. */
  today: string
  onOpenChange: (open: boolean) => void
}

/** Add a subscription in two steps: pick a service, then its plan, price, account and date. */
export function SubscriptionDialog({ accounts, today, onOpenChange }: SubscriptionDialogProps) {
  const { common, subscriptions } = useMessages()
  const catalogue = useCatalogue()
  const [step, setStep] = useState<Step>(PICK)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const renderPicker = () => {
    if (catalogue.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={subscriptions.pick.loadFailed} />
          <Button variant="outline" onClick={() => void catalogue.refetch()}>
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (catalogue.isPending) {
      return (
        <div
          className="flex flex-col gap-3"
          aria-busy="true"
          aria-label={subscriptions.pick.loading}
        >
          {Array.from({ length: LOADING_ROW_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-12" />
          ))}
        </div>
      )
    }
    return (
      <ServicePicker
        catalogue={catalogue.data}
        onPick={(service) => {
          setStep({ mode: 'form', service })
        }}
        onPickCustom={() => {
          setStep({ mode: 'form', service: null })
        }}
      />
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        // Keep the dialog up while saving so the outcome is never hidden.
        if (!isSubmitting) onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        {step.mode === 'form' && catalogue.data ? (
          <SubscriptionForm
            catalogue={catalogue.data}
            service={step.service}
            accounts={accounts}
            today={today}
            onBack={() => {
              setStep(PICK)
            }}
            onDone={() => {
              onOpenChange(false)
            }}
            onSubmittingChange={setIsSubmitting}
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{subscriptions.pick.title}</DialogTitle>
              <DialogDescription>{subscriptions.pick.description}</DialogDescription>
            </DialogHeader>
            {renderPicker()}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
