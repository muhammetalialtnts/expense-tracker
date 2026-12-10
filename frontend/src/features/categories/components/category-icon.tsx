import { createElement } from 'react'

import { getCategoryIcon } from '../category-appearance'

interface CategoryIconProps {
  /** The icon name the API stores, e.g. "heart-pulse". */
  name: string
  className?: string
}

/** The lucide icon for a stored icon name (or a generic tag if this browser doesn't know it). */
export function CategoryIcon({ name, className }: CategoryIconProps) {
  // createElement: the icons are module-level components picked by name, not created here.
  return createElement(getCategoryIcon(name), { className, 'aria-hidden': true })
}
