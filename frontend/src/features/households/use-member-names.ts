import { useMemo } from 'react'

import { useMessages } from '@/i18n/language-context'

import type { Member } from './api'
import { buildMemberNames } from './member-names'

/** What to call each member of a household, in the active language. */
export function useMemberNames(members: readonly Member[] | undefined): {
  names: ReadonlyMap<string, string>
  nameOf: (memberId: string) => string
} {
  const { balances } = useMessages().households
  const names = useMemo(
    () => buildMemberNames(members ?? [], { you: balances.you, left: balances.left }),
    [members, balances],
  )
  return { names, nameOf: (memberId) => names.get(memberId) ?? balances.someone }
}
