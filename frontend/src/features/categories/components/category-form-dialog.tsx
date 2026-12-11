import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'

import { type ChoiceOption, ChoiceGridField } from '@/components/form/choice-grid-field'
import { FormError } from '@/components/form/form-error'
import { SelectField } from '@/components/form/select-field'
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
import { applyServerErrors, type CodeFieldErrors } from '@/features/auth/form-errors'

import { type Category, type CategoryKind, useCreateCategory, useUpdateCategory } from '../api'
import { CATEGORY_COLORS, CATEGORY_ICON_NAMES, getIconLabel } from '../category-appearance'
import {
  CATEGORY_FIELDS,
  type CategoryFormValues,
  categoryFormSchema,
  getParentOptions,
  TOP_LEVEL,
  toCategoryCreate,
  toCategoryFormValues,
  toCategoryUpdate,
} from '../category-form'
import { CategoryIcon } from './category-icon'
import { useMessages } from '@/i18n/language-context'
import type { Messages } from '@/i18n/messages'

type CategoryField = (typeof CATEGORY_FIELDS)[number]

function codeFields(text: Messages['categories']['form']): CodeFieldErrors<CategoryField> {
  return {
    CATEGORY_NAME_TAKEN: { field: 'name', message: text.nameTaken },
    INVALID_PARENT_CATEGORY: { field: 'parent', message: text.invalidParent },
  }
}

function colourOptions(names: Messages['categories']['colours']): ChoiceOption[] {
  return CATEGORY_COLORS.map(({ value, name }) => ({
    value,
    label: names[name],
    content: <span className="size-5 rounded-full" style={{ backgroundColor: value }} />,
  }))
}

function iconOption(name: string): ChoiceOption {
  return {
    value: name,
    label: getIconLabel(name),
    content: <CategoryIcon name={name} className="size-4" />,
  }
}

/** The saved value stays pickable even if it isn't one of the presets. */
function withCurrent(
  options: ChoiceOption[],
  current: string | undefined,
  make: (value: string) => ChoiceOption,
) {
  if (current === undefined || options.some((option) => option.value === current)) return options
  return [make(current), ...options]
}

interface CategoryFormDialogProps {
  onOpenChange: (open: boolean) => void
  /** The category to edit, or `null` to create one of `kind`. */
  category: Category | null
  kind: CategoryKind
  categories: readonly Category[]
}

/** Create or edit a category. Mount it with a `key` per category so each opens with fresh values. */
export function CategoryFormDialog({
  onOpenChange,
  category,
  kind,
  categories,
}: CategoryFormDialogProps) {
  const isEditing = category !== null
  const { common, categories: text } = useMessages()
  const createCategory = useCreateCategory()
  const updateCategory = useUpdateCategory()
  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: toCategoryFormValues(category, kind),
  })
  const { isSubmitting, errors } = form.formState
  const color = useWatch({ control: form.control, name: 'color' })
  const icon = useWatch({ control: form.control, name: 'icon' })

  const hasChildren = isEditing && categories.some((other) => other.parent_id === category.id)
  const parentOptions = useMemo(
    () => [
      { value: TOP_LEVEL, label: text.form.topLevel },
      ...getParentOptions(categories, kind, category).map((parent) => ({
        value: parent.id,
        label: parent.name,
      })),
    ],
    [categories, kind, category, text.form.topLevel],
  )
  const colorOptions = withCurrent(colourOptions(text.colours), category?.color, (value) => ({
    value,
    label: text.form.currentColour,
    content: <span className="size-5 rounded-full" style={{ backgroundColor: value }} />,
  }))
  const iconOptions = withCurrent(CATEGORY_ICON_NAMES.map(iconOption), category?.icon, iconOption)

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (isEditing) {
        const changes = toCategoryUpdate(values, category)
        if (Object.keys(changes).length > 0) {
          await updateCategory.mutateAsync({ id: category.id, body: changes })
          toast.success(common.savedToast(values.name))
        }
      } else {
        await createCategory.mutateAsync(toCategoryCreate(values))
        toast.success(common.addedToast(values.name))
      }
      onOpenChange(false)
    } catch (error) {
      applyServerErrors(form.setError, error, CATEGORY_FIELDS, codeFields(text.form))
    }
  })

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        // Keep the dialog up while saving so the outcome is never hidden.
        if (!isSubmitting) onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <form noValidate onSubmit={(event) => void onSubmit(event)}>
          <FieldGroup>
            <DialogHeader>
              <DialogTitle>
                {isEditing ? text.form.editTitle : text.newOfKind(text.kinds[kind].singular)}
              </DialogTitle>
              <DialogDescription>
                {isEditing
                  ? text.form.editDescription(text.kinds[kind].title)
                  : text.form.newDescription}
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-end gap-3">
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: color }}
                aria-hidden
              >
                <CategoryIcon name={icon} className="size-4" />
              </span>
              <div className="flex-1">
                <TextField
                  control={form.control}
                  name="name"
                  label={common.name}
                  autoComplete="off"
                />
              </div>
            </div>
            {hasChildren ? null : (
              <SelectField
                control={form.control}
                name="parent"
                label={text.form.parent}
                options={parentOptions}
                description={text.form.parentHint}
              />
            )}
            <ChoiceGridField
              control={form.control}
              name="color"
              label={text.form.colour}
              options={colorOptions}
            />
            <ChoiceGridField
              control={form.control}
              name="icon"
              label={text.form.icon}
              options={iconOptions}
            />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  {common.cancel}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? common.saving : isEditing ? common.saveChanges : text.form.submit}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
