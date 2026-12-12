/**
 * Prefix of every recurring query: the list, details and the upcoming view all change on any
 * mutation. In its own file because transactions refresh recurring payments and the other way round.
 */
export const recurringQueryKey = ['recurring'] as const
