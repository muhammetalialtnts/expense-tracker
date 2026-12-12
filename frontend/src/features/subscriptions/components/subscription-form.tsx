import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft } from 'lucide-react'
import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'

import { DateField } from '@/components/form/date-field'
import { FormError } from '@/components/form/form-error'
import { SelectField } from '@/components/form/select-field'
import { SwitchField } from '@/components/form/switch-field'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import type { Account } from '@/features/accounts/api'
import { applyServerErrors } from '@/features/auth/form-errors'
import { describeSchedule, FREQUENCIES } from '@/features/recurring/recurring-display'
import { getAccountOptions } from '@/features/transactions/transaction-form'
import { useMessages } from '@/i18n/language-context'
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import {
  type Catalogue,
  type CataloguePlan,
  type CatalogueService,
  useCreateSubscription,
} from '../api'
import {
  findPlan,
  localizedName,
  makeSubscriptionSchema,
  SUBSCRIPTION_FIELDS,
  subscriptionName,
  type SubscriptionFormValues,
  suggestedAmount,
  toSubscriptionCreate,
  toSubscriptionFormValues,
} from '../subscription-form'

interface SubscriptionFormProps {
  catalogue: Catalogue
  /** The picked service, or `null` for one of the user's own. */
  service: CatalogueService | null
  accounts: readonly Account[]
  /** Today in the user's time zone: the date the form begins with. */
  today: string
  onBack: () => void
  onDone: () => void
  onSubmittingChange: (isSubmitting: boolean) => void
}

/** Step two of adding a subscription: plan, price, account and date. */
export function SubscriptionForm({
  catalogue,
  service,
  accounts,
  today,
  onBack,
  onDone,
  onSubmittingChange,
}: SubscriptionFormProps) {
  const { common, recurring, subscriptions, transactions } = useMessages()
  const text = subscriptions.form
  const createSubscription = useCreateSubscription()
  const schema = useMemo(() => makeSubscriptionSchema(accounts), [accounts])
  const form = useForm<SubscriptionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toSubscriptionFormValues(service, catalogue, accounts, today),
  })
  const { isSubmitting, errors } = form.formState
  const [planId, accountId, frequency, startDate] = useWatch({
    control: form.control,
    name: ['plan_id', 'account_id', 'frequency', 'start_date'],
  })
  const plan = findPlan(service, planId)
  const currencyOf = (id: string) => accounts.find((account) => account.id === id)?.currency
  const currency = currencyOf(accountId)
  const accountOptions = getAccountOptions(accounts)
  const category = catalogue.categories.find((candidate) => candidate.key === service?.category)

  const changePlan = (nextId: string) => {
    const next = findPlan(service, nextId)
    if (!service || !next) return
    form.setValue('name', subscriptionName(service, next))
    form.setValue('frequency', next.frequency)
    form.setValue('amount', suggestedAmount(next, catalogue.currency, currency))
    form.clearErrors('amount')
  }
  const changeAccount = (nextId: string) => {
    const nextCurrency = currencyOf(nextId)
    // The same number would be a different amount in another currency.
    if (nextCurrency === currency) return
    form.setValue('amount', suggestedAmount(plan, catalogue.currency, nextCurrency))
    form.clearErrors('amount')
  }

  const onSubmit = form.handleSubmit(async (values) => {
    onSubmittingChange(true)
    try {
      await createSubscription.mutateAsync(toSubscriptionCreate(values, service, accounts))
    } catch (error) {
      applyServerErrors(form.setError, error, SUBSCRIPTION_FIELDS)
      return
    } finally {
      onSubmittingChange(false)
    }
    toast.success(common.addedToast(values.name))
    onDone()
  })

  const planLabel = ({ name, amount_minor }: CataloguePlan) =>
    amount_minor === null
      ? localizedName(name)
      : text.planWithPrice(localizedName(name), formatMoney(amount_minor, catalogue.currency))
  const priceHint = () => {
    if (!service || !plan) return undefined
    if (plan.amount_minor === null) return text.priceUnknown
    if (currency !== catalogue.currency) {
      return text.otherCurrency(formatMoney(plan.amount_minor, catalogue.currency))
    }
    return text.priceCheckedOn(formatIsoDate(service.prices_checked_on))
  }

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)}>
      <FieldGroup>
        <DialogHeader>
          <DialogTitle>{service ? text.title(service.name) : text.customTitle}</DialogTitle>
          <DialogDescription>
            {category ? text.description(localizedName(category.name)) : text.customDescription}
          </DialogDescription>
        </DialogHeader>
        {service ? (
          <SelectField
            control={form.control}
            name="plan_id"
            label={text.plan}
            options={service.plans.map((option) => ({
              value: option.id,
              label: planLabel(option),
            }))}
            onValueChange={changePlan}
          />
        ) : (
          <>
            <TextField control={form.control} name="name" label={common.name} autoComplete="off" />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="category"
                label={text.category}
                options={catalogue.categories.map((option) => ({
                  value: option.key,
                  label: localizedName(option.name),
                }))}
              />
              <SelectField
                control={form.control}
                name="frequency"
                label={recurring.form.frequency}
                options={FREQUENCIES.map((value) => ({
                  value,
                  label: recurring.frequencies[value],
                }))}
              />
            </div>
          </>
        )}
        <SelectField
          control={form.control}
          name="account_id"
          label={transactions.form.account}
          options={accountOptions}
          placeholder={transactions.form.chooseAccount}
          onValueChange={changeAccount}
        />
        <TextField
          control={form.control}
          name="amount"
          label={currency ? transactions.form.amountIn(currency) : transactions.form.amount}
          autoComplete="off"
          description={priceHint()}
        />
        <DateField
          control={form.control}
          name="start_date"
          label={text.startDate}
          description={describeSchedule({
            frequency,
            interval: plan?.interval ?? 1,
            startDate,
            today,
          })}
        />
        <SwitchField
          control={form.control}
          name="auto_post"
          label={recurring.form.autoPost}
          description={text.autoPostHint}
        />
        <FormError message={errors.root?.server?.message} />
        <DialogFooter className="sm:justify-between">
          <Button type="button" variant="ghost" disabled={isSubmitting} onClick={onBack}>
            <ArrowLeft aria-hidden />
            {text.back}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? common.saving : text.submit}
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  )
}
