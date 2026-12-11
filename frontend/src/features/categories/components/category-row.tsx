import { EllipsisVertical, Pencil, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

import type { Category } from '../api'
import { CategoryIcon } from './category-icon'
import { useMessages } from '@/i18n/language-context'

interface CategoryRowProps {
  category: Category
  isSubcategory?: boolean
  onEdit: (category: Category) => void
  onDelete: (category: Category) => void
}

export function CategoryRow({
  category,
  isSubcategory = false,
  onEdit,
  onDelete,
}: CategoryRowProps) {
  const { common } = useMessages()
  return (
    <li
      aria-label={category.name}
      className={cn('flex items-center gap-3 py-2', isSubcategory && 'ps-10')}
    >
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-white"
        style={{ backgroundColor: category.color }}
        aria-hidden
      >
        <CategoryIcon name={category.icon} className="size-4" />
      </span>
      <span className="flex-1 truncate">{category.name}</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={common.actionsFor(category.name)}>
            <EllipsisVertical aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => {
              onEdit(category)
            }}
          >
            <Pencil aria-hidden />
            {common.edit}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              onDelete(category)
            }}
          >
            <Trash2 aria-hidden />
            {common.delete}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
