import type { Location } from 'react-router'

export const LOGIN_PATH = '/login'
export const REGISTER_PATH = '/register'
export const HOME_PATH = '/'

/** Starts with one `/` that is not followed by another slash or a backslash. */
const SAME_APP_PATH = /^\/(?![/\\])/

/** Router state carried to /login (and /register) so the user lands back where they started. */
export interface ReturnState {
  from: string
}

export function toReturnState(location: Pick<Location, 'pathname' | 'search' | 'hash'>) {
  return { from: `${location.pathname}${location.search}${location.hash}` } satisfies ReturnState
}

/**
 * Where to go after signing in. Only same-app absolute paths are accepted, so crafted state
 * can never send the user to another site (browsers read `//x` and `/\x` as another host).
 */
export function getReturnPath(state: unknown): string {
  if (typeof state !== 'object' || state === null || !('from' in state)) return HOME_PATH
  const { from } = state
  if (typeof from !== 'string' || !SAME_APP_PATH.test(from)) return HOME_PATH
  if (from === LOGIN_PATH || from === REGISTER_PATH) return HOME_PATH
  return from
}
