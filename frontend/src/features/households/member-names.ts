import type { Member } from './api'

export interface MemberLabels {
  you: string
  /** Wraps the name of someone who has left, e.g. `Ayşe (left)`. */
  left: (name: string) => string
}

/** What to call each member: "You" for the signed-in person, and a note for people who left. */
export function buildMemberNames(
  members: readonly Member[],
  labels: MemberLabels,
): ReadonlyMap<string, string> {
  const names = new Map<string, string>()
  for (const member of members) {
    if (member.is_me) names.set(member.id, labels.you)
    else
      names.set(
        member.id,
        member.is_active ? member.display_name : labels.left(member.display_name),
      )
  }
  return names
}

/** A name for an id the member list does not know (it should not happen: be polite anyway). */
export function nameOf(names: ReadonlyMap<string, string>, memberId: string, unknown: string) {
  return names.get(memberId) ?? unknown
}
