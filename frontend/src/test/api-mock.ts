import type { User } from '@/features/auth/api'
import { apiClient } from '@/lib/api-client'

/** The shape openapi-fetch resolves with; `unwrap()` reads it. */
export interface MockResult {
  data?: unknown
  error?: unknown
  response: Response
}

type MockHandler = MockResult | ((init: unknown) => MockResult | Promise<MockResult>)
type MockRoutes = Partial<Record<string, MockHandler>>

const OK_STATUS = 200
const NO_CONTENT_STATUS = 204

export const testUser: User = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'ada@example.com',
  name: 'Ada Lovelace',
  default_currency: 'EUR',
  timezone: 'Europe/London',
  created_at: '2026-01-01T00:00:00Z',
  needs_setup: false,
}

export function okResult(data: unknown, status = OK_STATUS): MockResult {
  return { data, response: new Response(null, { status }) }
}

export function noContentResult(): MockResult {
  return { response: new Response(null, { status: NO_CONTENT_STATUS }) }
}

export function errorResult(
  status: number,
  code: string,
  message = code,
  details: unknown[] | null = null,
): MockResult {
  return { error: { error: { code, message, details } }, response: new Response(null, { status }) }
}

export const notAuthenticated = () => errorResult(401, 'NOT_AUTHENTICATED', 'Not authenticated')
export const healthy = () => okResult({ status: 'ok', database: 'ok' })

function respondWith(routes: MockRoutes) {
  // Async so a handler that throws behaves like fetch failing (a rejected promise).
  return async (path: string, init?: unknown): Promise<MockResult> => {
    await Promise.resolve()
    const handler = routes[path]
    if (handler === undefined) throw new TypeError(`No mock for ${path}`)
    return typeof handler === 'function' ? handler(init) : handler
  }
}

interface MockApiRoutes {
  get?: MockRoutes
  post?: MockRoutes
  patch?: MockRoutes
  put?: MockRoutes
  delete?: MockRoutes
}

/**
 * Replace the `apiClient` methods with canned responses keyed by path. Unmocked paths reject,
 * which `unwrap()` reports as a network error. Restore with `vi.restoreAllMocks()`.
 */
export function mockApi({
  get = {},
  post = {},
  patch = {},
  put = {},
  delete: del = {},
}: MockApiRoutes) {
  const getSpy = vi.spyOn(apiClient, 'GET').mockImplementation(respondWith(get))
  const postSpy = vi.spyOn(apiClient, 'POST').mockImplementation(respondWith(post))
  // PATCH and DELETE each have a single path, so their typed response is too narrow for `unknown`
  // mock data; the cast keeps one generic responder for every method.
  const patchSpy = vi
    .spyOn(apiClient, 'PATCH')
    .mockImplementation(respondWith(patch) as typeof apiClient.PATCH)
  const putSpy = vi
    .spyOn(apiClient, 'PUT')
    .mockImplementation(respondWith(put) as typeof apiClient.PUT)
  const deleteSpy = vi
    .spyOn(apiClient, 'DELETE')
    .mockImplementation(respondWith(del) as typeof apiClient.DELETE)
  return { getSpy, postSpy, patchSpy, putSpy, deleteSpy }
}

/** The calls a spy from `mockApi` received for one path (the typed overloads hide `mock.calls`). */
export function callsTo(spy: { mock: { calls: unknown[][] } }, path: string): unknown[][] {
  return spy.mock.calls.filter(([calledPath]) => calledPath === path)
}

/** A signed-in session as `testUser`, with a healthy API. */
export function mockSignedIn(
  post: MockRoutes = {},
  other: Omit<MockApiRoutes, 'get' | 'post'> = {},
) {
  return mockApi({
    get: { '/api/v1/auth/me': okResult(testUser), '/api/v1/health': healthy() },
    post,
    ...other,
  })
}

/** No session, with a healthy API. */
export function mockSignedOut(post: MockRoutes = {}) {
  return mockApi({
    get: { '/api/v1/auth/me': notAuthenticated(), '/api/v1/health': healthy() },
    post,
  })
}
