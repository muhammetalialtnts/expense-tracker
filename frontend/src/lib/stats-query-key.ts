/**
 * Every total and chart (dashboard, reports) is cached under this key. They are sums over
 * transactions, accounts and categories, so each change to one of those must invalidate it.
 */
export const statsQueryKey = ['stats'] as const
