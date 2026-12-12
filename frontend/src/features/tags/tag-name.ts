/** Same limits as the backend (`app/models/tag.py`). */
export const TAG_NAME_MAX_LENGTH = 30
export const MAX_TAGS_PER_TRANSACTION = 10

/** The Turkish dotted and dotless i, which count as the same letter as "i" (as in the backend). */
const TURKISH_I_PATTERN = /[Iİı]/g

/**
 * The form of a name the app compares: case and the Turkish i variants do not matter. It decides
 * whether to offer "create"; the backend has the final say on duplicates.
 */
export function tagNameKey(name: string): string {
  return name.trim().normalize('NFC').replace(TURKISH_I_PATTERN, 'i').toLowerCase()
}

export function findTagByName<T extends { name: string }>(
  tags: readonly T[],
  name: string,
): T | undefined {
  const key = tagNameKey(name)
  return tags.find((tag) => tagNameKey(tag.name) === key)
}
