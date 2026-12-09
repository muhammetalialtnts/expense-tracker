import type { User } from '@/features/auth/api'
import { apiClient } from '@/lib/api-client'

/** The shape openapi-fetch resolves with; `unwrap()` reads it. */
export interface MockResult {
  data?: unknown
  error?: unknown
  response: Response
}

type MockHandler = MockResult | ((init: unknown) => MockResult)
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
  return (path: string, init?: unknown): Promise<MockResult> => {
    const handler = routes[path]
    if (handler === undefined) return Promise.reject(new Error(`No mock for ${path}`))
    return Promise.resolve(typeof handler === 'function' ? handler(init) : handler)
  }
}

/**
 * Replace `apiClient.GET` / `apiClient.POST` with canned responses keyed by path. Unmocked paths
 * reject, which `unwrap()` reports as a network error. Restore with `vi.restoreAllMocks()`.
 */
export function mockApi({ get = {}, post = {} }: { get?: MockRoutes; post?: MockRoutes }) {
  // The client's generic signatures can't be satisfied by a test double; the cast is test-only.
  const getSpy = vi
    .spyOn(apiClient, 'GET')
    .mockImplementation(respondWith(get) as unknown as typeof apiClient.GET)
  const postSpy = vi
    .spyOn(apiClient, 'POST')
    .mockImplementation(respondWith(post) as unknown as typeof apiClient.POST)
  return { getSpy, postSpy }
}

/** A signed-in session as `testUser`, with a healthy API. */
export function mockSignedIn(post: MockRoutes = {}) {
  return mockApi({
    get: { '/api/v1/auth/me': okResult(testUser), '/api/v1/health': healthy() },
    post,
  })
}

/** No session, with a healthy API. */
export function mockSignedOut(post: MockRoutes = {}) {
  return mockApi({
    get: { '/api/v1/auth/me': notAuthenticated(), '/api/v1/health': healthy() },
    post,
  })
}
