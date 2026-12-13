import createClient from 'openapi-fetch'

import type { components, paths } from '@/lib/api-types'
import { CLIENT_ID } from '@/lib/client-id'
import { env } from '@/lib/env'

type ErrorResponse = components['schemas']['ErrorResponse']
type ErrorDetails = ErrorResponse['error']['details']

export const NETWORK_ERROR_CODE = 'NETWORK_ERROR'
export const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR'

/** Every failed API call surfaces as an ApiError carrying the backend's error code. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: ErrorDetails

  constructor(
    status: number,
    code: string,
    message: string,
    details: ErrorDetails = null,
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }

  get isClientError(): boolean {
    return this.status >= 400 && this.status < 500
  }
}

/** Typed client generated from the backend's OpenAPI schema. Sends the session cookie. */
export const apiClient = createClient<paths>({
  baseUrl: env.apiUrl,
  credentials: 'include',
  headers: CLIENT_ID ? { 'X-Client-Id': CLIENT_ID } : {},
})

function isErrorResponse(body: unknown): body is ErrorResponse {
  if (typeof body !== 'object' || body === null || !('error' in body)) return false
  const { error } = body
  return typeof error === 'object' && error !== null && 'code' in error && 'message' in error
}

export function toApiError(status: number, body: unknown): ApiError {
  if (isErrorResponse(body)) {
    const { code, message, details } = body.error
    return new ApiError(status, code, message, details ?? null)
  }
  return new ApiError(status, UNKNOWN_ERROR_CODE, `Request failed with status ${String(status)}`)
}

interface ClientResult<T> {
  data?: T
  error?: unknown
  response: Response
}

/** Await an `apiClient` call and return its data, or throw an ApiError. */
export async function unwrap<T>(request: Promise<ClientResult<T>>): Promise<T> {
  let result: ClientResult<T>
  try {
    result = await request
  } catch (cause) {
    throw new ApiError(0, NETWORK_ERROR_CODE, 'Could not reach the server', null, { cause })
  }
  const { data, error, response } = result
  if (error !== undefined || !response.ok) {
    throw toApiError(response.status, error)
  }
  return data as T
}
