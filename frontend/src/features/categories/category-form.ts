import { z } from 'zod'

import type { Category, CategoryCreate, CategoryKind, CategoryUpdate } from './api'
import { localized } from '@/i18n/current'

/** Same limits and patterns as the backend (`app/models/category.py`). */
export const CATEGORY_NAME_MAX_LENGTH = 50
const COLOR_PATTERN = /^#[0-9a-f]{6}$/
const ICON_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** The parent select's value for "no parent". Radix Select can't use an empty string. */
export const TOP_LEVEL = 'none'

export const CATEGORY_FIELDS = ['name', 'kind', 'color', 'icon', 'parent'] as const

export const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(
      1,
      localized((m) => m.common.validation.enterName),
    )
    .max(
      CATEGORY_NAME_MAX_LENGTH,
      localized((m) => m.common.validation.maxCharacters(CATEGORY_NAME_MAX_LENGTH)),
    ),
  kind: z.enum(['expense', 'income']),
  color: z.string().regex(
    COLOR_PATTERN,
    localized((m) => m.categories.form.chooseColour),
  ),
  icon: z.string().regex(
    ICON_PATTERN,
    localized((m) => m.categories.form.chooseIcon),
  ),
  /** A top-level category id, or `TOP_LEVEL`. */
  parent: z.string(),
})

export type CategoryFormValues = z.infer<typeof categoryFormSchema>

const DEFAULT_COLOR = '#3b82f6'
const DEFAULT_ICON = 'circle-ellipsis'

export function toCategoryFormValues(
  category: Category | null,
  kind: CategoryKind,
): CategoryFormValues {
  if (!category) {
    return { name: '', kind, color: DEFAULT_COLOR, icon: DEFAULT_ICON, parent: TOP_LEVEL }
  }
  return {
    name: category.name,
    kind: category.kind,
    color: category.color,
    icon: category.icon,
    parent: category.parent_id ?? TOP_LEVEL,
  }
}

function toParentId(parent: string): string | null {
  return parent === TOP_LEVEL ? null : parent
}

export function toCategoryCreate(values: CategoryFormValues): CategoryCreate {
  return {
    name: values.name,
    kind: values.kind,
    color: values.color,
    icon: values.icon,
    parent_id: toParentId(values.parent),
  }
}

/** Only what changed. The kind is fixed once a category exists, so it is never sent. */
export function toCategoryUpdate(values: CategoryFormValues, category: Category): CategoryUpdate {
  const update: CategoryUpdate = {}
  if (values.name !== category.name) update.name = values.name
  if (values.color !== category.color) update.color = values.color
  if (values.icon !== category.icon) update.icon = values.icon
  const parentId = toParentId(values.parent)
  if (parentId !== category.parent_id) update.parent_id = parentId
  return update
}

export interface CategoryGroup {
  category: Category
  children: Category[]
}

/**
 * Top-level categories of one kind with their subcategories, keeping the API's name order.
 * A subcategory whose parent is missing (shouldn't happen) is shown at the top level.
 */
export function groupCategories(categories: readonly Category[], kind: CategoryKind) {
  const ofKind = categories.filter((category) => category.kind === kind)
  const topLevelIds = new Set(
    ofKind.filter((category) => category.parent_id === null).map((category) => category.id),
  )
  const groups: CategoryGroup[] = []
  const byId = new Map<string, CategoryGroup>()
  for (const category of ofKind) {
    if (category.parent_id !== null && topLevelIds.has(category.parent_id)) continue
    const group = { category, children: [] }
    groups.push(group)
    byId.set(category.id, group)
  }
  for (const category of ofKind) {
    if (category.parent_id === null) continue
    byId.get(category.parent_id)?.children.push(category)
  }
  return groups
}

/** Categories this one can be nested under: top-level, same kind, not itself. */
export function getParentOptions(
  categories: readonly Category[],
  kind: CategoryKind,
  editing: Category | null,
) {
  return categories.filter(
    (category) =>
      category.kind === kind && category.parent_id === null && category.id !== editing?.id,
  )
}

/** Where a deleted category's transactions can move: same kind, not itself. */
export function getReplacementOptions(categories: readonly Category[], deleting: Category) {
  return categories.filter(
    (category) => category.kind === deleting.kind && category.id !== deleting.id,
  )
}
