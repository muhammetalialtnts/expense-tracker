/** Everything about households lives under this key, so one call refreshes all of it. */
export const householdsQueryKey = ['households'] as const

/** How transactions are split, one entry per transaction. */
export const splitsQueryKey = ['transaction-splits'] as const
