import type { CategoryKind } from './api'

/** Display order on the page, matching the API's (expense first). */
export const CATEGORY_KINDS = ['expense', 'income'] as const satisfies readonly CategoryKind[]
