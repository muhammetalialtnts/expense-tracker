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
      form.setError('replacement', { message: 'Choose a category for its transactions.' })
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
    toast.success(`${category.name} deleted.`)
    onOpenChange(false)
  })

  const renderBody = () => {
    if (subcategoryCount > 0) {
      return (
        <AlertDialogDescription>
          {subcategoryCount === 1
            ? `${category.name} has a subcategory. Delete it or move it to another parent first.`
            : `${category.name} has ${String(subcategoryCount)} subcategories. Delete them or move them to another parent first.`}
        </AlertDialogDescription>
      )
    }
    if (!needsReplacement) {
      return <AlertDialogDescription>This can’t be undone.</AlertDialogDescription>
    }
    if (replacements.length === 0) {
      return (
        <AlertDialogDescription>
          {category.name} has transactions, and there is no other {category.kind} category to move
          them to. Add one first.
        </AlertDialogDescription>
      )
    }
    return (
      <>
        <AlertDialogDescription>
          {category.name} has transactions. Choose a category to move them to; then it is deleted.
        </AlertDialogDescription>
        <SelectField
          control={form.control}
          name="replacement"
          label="Move transactions to"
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
              <AlertDialogTitle>Delete {category.name}?</AlertDialogTitle>
            </AlertDialogHeader>
            {renderBody()}
            <FormError message={errors.root?.server?.message} />
            <AlertDialogFooter>
              <AlertDialogCancel type="button" disabled={isSubmitting}>
                {canDelete ? 'Cancel' : 'Close'}
              </AlertDialogCancel>
              {canDelete ? (
                <Button type="submit" variant="destructive" disabled={isSubmitting}>
                  {isSubmitting ? 'Deleting…' : needsReplacement ? 'Move and delete' : 'Delete'}
                </Button>
              ) : null}
            </AlertDialogFooter>
          </FieldGroup>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
