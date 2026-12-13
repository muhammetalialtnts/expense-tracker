/** Names this browser tab, so it can ignore the live signal about a change it made itself. */
export const CLIENT_ID = createClientId()

/** `crypto.randomUUID` is missing on plain http pages that aren't localhost (a phone at home). */
function createClientId(): string | null {
  return 'randomUUID' in crypto ? crypto.randomUUID() : null
}
