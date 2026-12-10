import { Plus } from 'lucide-react'
import { Fragment, useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

import { type Category, type CategoryKind, useCategories } from '../api'
import { groupCategories } from '../category-form'
import { CATEGORY_KINDS, KIND_LABELS } from '../category-kinds'
import { CategoryFormDialog } from '../components/category-form-dialog'
import { CategoryRow } from '../components/category-row'
import { DeleteCategoryDialog } from '../components/delete-category-dialog'

const LOADING_ROW_COUNT = 4

/** Which dialog is open, if any. */
type DialogState =
  | { mode: 'closed' }
  | { mode: 'create'; kind: CategoryKind }
  | { mode: 'edit'; category: Category }
  | { mode: 'delete'; category: Category }

const CLOSED: DialogState = { mode: 'closed' }

export function CategoriesPage() {
  const categories = useCategories()
  const [dialog, setDialog] = useState<DialogState>(CLOSED)
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(CLOSED)
  }
  const edit = (category: Category) => {
    setDialog({ mode: 'edit', category })
  }
  const remove = (category: Category) => {
    setDialog({ mode: 'delete', category })
  }

  const renderList = (kind: CategoryKind) => {
    if (categories.isPending) {
      return (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading categories">
          {Array.from({ length: LOADING_ROW_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-8" />
          ))}
        </div>
      )
    }
    if (categories.isError) return null
    const groups = groupCategories(categories.data, kind)
    if (groups.length === 0) {
      return (
        <p className="text-sm text-muted-foreground">
          No {KIND_LABELS[kind].singular} categories yet.
        </p>
      )
    }
    return (
      <ul className="divide-y" aria-label={`${KIND_LABELS[kind].title} categories`}>
        {groups.map(({ category, children }) => (
          <Fragment key={category.id}>
            <CategoryRow category={category} onEdit={edit} onDelete={remove} />
            {children.map((child) => (
              <CategoryRow
                key={child.id}
                category={child}
                isSubcategory
                onEdit={edit}
                onDelete={remove}
              />
            ))}
          </Fragment>
        ))}
      </ul>
    )
  }

  const all = categories.data ?? []

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
        <p className="text-muted-foreground">Group your spending and income.</p>
      </div>

      {categories.isError ? (
        <div className="flex flex-col items-start gap-3">
          <FormError message="Could not load your categories." />
          <Button variant="outline" onClick={() => void categories.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {CATEGORY_KINDS.map((kind) => (
            <Card key={kind}>
              <CardHeader>
                <CardTitle>
                  <h2>{KIND_LABELS[kind].title}</h2>
                </CardTitle>
                <CardAction>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={categories.isPending}
                    onClick={() => {
                      setDialog({ mode: 'create', kind })
                    }}
                  >
                    <Plus aria-hidden />
                    New {KIND_LABELS[kind].singular} category
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent>{renderList(kind)}</CardContent>
            </Card>
          ))}
        </div>
      )}

      {dialog.mode === 'create' ? (
        <CategoryFormDialog
          key={`new-${dialog.kind}`}
          category={null}
          kind={dialog.kind}
          categories={all}
          onOpenChange={closeDialog}
        />
      ) : null}
      {dialog.mode === 'edit' ? (
        <CategoryFormDialog
          key={dialog.category.id}
          category={dialog.category}
          kind={dialog.category.kind}
          categories={all}
          onOpenChange={closeDialog}
        />
      ) : null}
      {dialog.mode === 'delete' ? (
        <DeleteCategoryDialog
          key={dialog.category.id}
          category={dialog.category}
          categories={all}
          onOpenChange={closeDialog}
        />
      ) : null}
    </div>
  )
}
