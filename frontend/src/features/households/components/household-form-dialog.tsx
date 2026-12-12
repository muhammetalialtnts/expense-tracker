import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { FormError } from '@/components/form/form-error'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { localized } from '@/i18n/current'
import { useMessages } from '@/i18n/language-context'

import { type Household, useCreateHousehold, useRenameHousehold } from '../api'
import { householdErrorMessage } from '../household-errors'

/** Same limit as the backend (`households.name`). */
const HOUSEHOLD_NAME_MAX_LENGTH = 100

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(
      1,
      localized((m) => m.households.form.enterName),
    )
    .max(
      HOUSEHOLD_NAME_MAX_LENGTH,
      localized((m) => m.common.validation.maxCharacters(HOUSEHOLD_NAME_MAX_LENGTH)),
    ),
})

type FormValues = z.infer<typeof schema>

interface HouseholdFormDialogProps {
  /** The household to rename, or `null` to create one. */
  household: Household | null
  onOpenChange: (open: boolean) => void
}

/** Create a household (and open it) or rename one. */
export function HouseholdFormDialog({ household, onOpenChange }: HouseholdFormDialogProps) {
  const { common, households } = useMessages()
  const text = households.form
  const isRenaming = household !== null
  const navigate = useNavigate()
  const create = useCreateHousehold()
  const rename = useRenameHousehold()
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: household?.name ?? '' },
  })
  const { isSubmitting, errors } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (household) {
        await rename.mutateAsync({ householdId: household.id, name: values.name })
        toast.success(text.renamedToast)
      } else {
        const created = await create.mutateAsync(values.name)
        toast.success(text.createdToast)
        await navigate(`/households/${created.id}`)
      }
    } catch (error) {
      form.setError('root.server', { message: householdErrorMessage(error) })
      return
    }
    onOpenChange(false)
  })

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!isSubmitting) onOpenChange(next)
      }}
    >
      <DialogContent>
        <form noValidate onSubmit={(event) => void onSubmit(event)}>
          <FieldGroup>
            <DialogHeader>
              <DialogTitle>{isRenaming ? text.renameTitle : text.createTitle}</DialogTitle>
              <DialogDescription>
                {isRenaming ? text.renameDescription : text.createDescription}
              </DialogDescription>
            </DialogHeader>
            <TextField
              control={form.control}
              name="name"
              label={text.name}
              description={isRenaming ? undefined : text.nameExample}
              autoComplete="off"
            />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  {common.cancel}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? common.saving : isRenaming ? common.saveChanges : text.create}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
