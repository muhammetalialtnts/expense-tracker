export const CONFIRM_EMAIL_PATH = '/email/confirm'
export const UNSUBSCRIBE_PATH = '/email/unsubscribe'

/** The token after the `#` of a link in an email, or `null` when there is none. */
export function readEmailToken(hash: string): string | null {
  return hash.length > 1 ? hash.slice(1) : null
}
