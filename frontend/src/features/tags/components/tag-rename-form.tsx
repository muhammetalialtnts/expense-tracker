import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api-client'

import { type Tag, useRenameTag } from '../api'
import { TAG_NAME_MAX_LENGTH } from '../tag-name'
import { localized } from '@/i18n/current'
import { useMessages } from '@/i18n/language-context'

const TAG_NAME_TAKEN = 'TAG_NAME_TAKEN'

const renameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      1,
      localized((m) => m.common.validation.enterName),
    )
    .max(
      TAG_NAME_MAX_LENGTH,
      localized((m) => m.common.validation.maxCharacters(TAG_NAME_MAX_LENGTH)),
    ),
})
type RenameValues = z.infer<typeof renameSchema>

interface TagRenameFormProps {
  tag: Tag
  onDone: () => void
}

/** One line: the new name and Save / Cancel. */
export function TagRenameForm({ tag, onDone }: TagRenameFormProps) {
  const { common, tags: text } = useMessages()
  const renameTag = useRenameTag()
  const form = useForm<RenameValues>({
    resolver: zodResolver(renameSchema),
    defaultValues: { name: tag.name },
  })
  const { errors, isSubmitting } = form.formState

  const onSubmit = form.handleSubmit(async ({ name }) => {
    try {
      if (name !== tag.name) await renameTag.mutateAsync({ id: tag.id, name })
    } catch (caught) {
      const isTaken = caught instanceof ApiError && caught.code === TAG_NAME_TAKEN
      form.setError('name', {
        message: isTaken
          ? text.taken
          : caught instanceof ApiError
            ? caught.message
            : common.errors.generic,
      })
      return
    }
    if (name !== tag.name) toast.success(text.manage.renamedToast)
    onDone()
  })

  return (
    <form noValidate className="flex flex-col gap-2" onSubmit={(event) => void onSubmit(event)}>
      <div className="flex items-center gap-2">
        <Input
          {...form.register('name')}
          aria-label={text.manage.newName}
          aria-invalid={errors.name !== undefined}
          autoComplete="off"
          autoFocus
          maxLength={TAG_NAME_MAX_LENGTH}
        />
        <Button type="submit" size="sm" disabled={isSubmitting}>
          {text.manage.save}
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={isSubmitting} onClick={onDone}>
          {common.cancel}
        </Button>
      </div>
      <FormError message={errors.name?.message} />
    </form>
  )
}
