/** One person's part of an expense, in minor units. */
export interface Share {
  memberId: string
  amountMinor: number
}

/**
 * Orders ids like the server does: UUIDs compared as numbers. A UUID is 32 hex digits, so
 * comparing the digits as text gives the same order.
 */
export function compareMemberIds(a: string, b: string): number {
  const left = a.replaceAll('-', '').toLowerCase()
  const right = b.replaceAll('-', '').toLowerCase()
  if (left === right) return 0
  return left < right ? -1 : 1
}

/**
 * Divide an amount between people as evenly as whole minor units allow. Everyone gets the
 * rounded-down share; the leftover minor units go one each to the people with the smallest ids,
 * exactly as the server does, so what is shown here is what gets saved. Shares come back in the
 * order the people were given.
 */
export function splitEqually(amountMinor: number, memberIds: readonly string[]): Share[] {
  if (memberIds.length === 0) return []
  const base = Math.floor(amountMinor / memberIds.length)
  const leftover = amountMinor - base * memberIds.length
  const luckyIds = new Set([...memberIds].sort(compareMemberIds).slice(0, leftover))
  return memberIds.map((memberId) => ({
    memberId,
    amountMinor: base + (luckyIds.has(memberId) ? 1 : 0),
  }))
}

/** What is still to share out: positive when the shares fall short, negative when they exceed. */
export function amountLeftToShare(amountMinor: number, shareAmounts: readonly number[]): number {
  return amountMinor - shareAmounts.reduce((sum, share) => sum + share, 0)
}
