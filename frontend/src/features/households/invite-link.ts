export const HOUSEHOLDS_PATH = '/households'
export const JOIN_PATH = '/households/join'

/**
 * The link to send. The token sits after the `#`, which browsers never send to a server, so it
 * does not end up in access logs.
 */
export function buildInviteLink(origin: string, token: string): string {
  return `${origin}${JOIN_PATH}#${token}`
}

/** The token from a URL fragment (`#abc`), or `null` when there is none. */
export function readInviteToken(hash: string): string | null {
  const token = hash.startsWith('#') ? hash.slice(1) : hash
  return token === '' ? null : token
}
