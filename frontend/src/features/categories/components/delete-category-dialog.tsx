import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { FormError } from '@/components/form/form-error'
import { SelectField } from '@/components/form/select-field'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { applyServerErrors } from '@/features/auth/form-errors'
import { ApiError } from '@/lib/api-client'

import { type Category, useDeleteCategory } from '../api'
import { getReplacementOptions } from '../category-form'
import { useMessages } from '@/i18n/language-context'

const HAS_TRANSACTIONS = 'CATEGORY_HAS_TRANSACTIONS'
const NO_REPLACEMENT = ''

const deleteSchema = z.object({ replacement: z.string() })
type DeleteValues = z.infer<typeof deleteSchema>

interface DeleteCategoryDialogProps {
  category: Category
  categories: readonly Category[]
  onOpenChange: (open: boolean) => void
}

/**
 * Deletes a category. If the API says it has transactions, asks where to move them first.
 * A category with subcategories can't be deleted, so the dialog only explains why.
 */
export function DeleteCategoryDialog({
  category,
  categories,
  onOpenChange,
}: DeleteCategoryDialogProps) {
  const deleteCategory = useDeleteCategory()
  const { common, categories: text } = useMessages()
  const { remove } = text
  const [needsReplacement, setNeedsReplacement] = useState(false)
  const form = useForm<DeleteValues>({
    resolver: zodResolver(deleteSchema),
    defaultValues: { replacement: NO_REPLACEMENT },
  })
  const { isSubmitting, errors } = form.formState

  const subcategoryCount = categories.filter((other) => other.parent_id === category.id).length
  const replacements = getReplacementOptions(categories, category).map((other) => ({
    value: other.id,
    label: other.name,
  }))

  const onSubmit = form.handleSubmit(async ({ replacement }) => {
    if (needsReplacement && replacement === NO_REPLACEMENT) {
      form.setError('replacement', { message: remove.chooseReplacement })
      return
    }
    try {
      await deleteCategory.mutateAsync({
        id: category.id,
        ...(needsReplacement && { replacementId: replacement }),
      })
    } catch (error) {
      if (error instanceof ApiError && error.code === HAS_TRANSACTIONS) {
        setNeedsReplacement(true)
        return
      }
      applyServerErrors(form.setError, error, ['replacement'])
      return
    }
    toast.success(text.deletedToast(category.name))
    onOpenChange(false)
  })

  const renderBody = () => {
    if (subcategoryCount > 0) {
      return (
        <AlertDialogDescription>
          {subcategoryCount === 1
            ? remove.oneSubcategory(category.name)
            : remove.manySubcategories(category.name, subcategoryCount)}
        </AlertDialogDescription>
      )
    }
    if (!needsReplacement) {
      return <AlertDialogDescription>{remove.cannotUndo}</AlertDialogDescription>
    }
    if (replacements.length === 0) {
      return (
        <AlertDialogDescription>
          {remove.noReplacement(category.name, text.kinds[category.kind].singular)}
        </AlertDialogDescription>
      )
    }
    return (
      <>
        <AlertDialogDescription>{remove.hasTransactions(category.name)}</AlertDialogDescription>
        <SelectField
          control={form.control}
          name="replacement"
          label={remove.moveTo}
          options={replacements}
        />
      </>
    )
  }

  const canDelete = subcategoryCount === 0 && !(needsReplacement && replacements.length === 0)

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!isSubmitting) onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <form noValidate onSubmit={(event) => void onSubmit(event)}>
          <FieldGroup>
            <AlertDialogHeader>
              <AlertDialogTitle>{remove.title(category.name)}</AlertDialogTitle>
            </AlertDialogHeader>
            {renderBody()}
            <FormError message={errors.root?.server?.message} />
            <AlertDialogFooter>
              <AlertDialogCancel type="button" disabled={isSubmitting}>
                {canDelete ? common.cancel : common.close}
              </AlertDialogCancel>
              {canDelete ? (
                <Button type="submit" variant="destructive" disabled={isSubmitting}>
                  {isSubmitting
                    ? common.deleting
                    : needsReplacement
                      ? remove.moveAndDelete
                      : common.delete}
                </Button>
              ) : null}
            </AlertDialogFooter>
          </FieldGroup>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
