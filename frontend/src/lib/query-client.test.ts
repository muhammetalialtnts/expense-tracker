import { ApiError } from './api-client'
import { shouldRetry } from './query-client'

describe('shouldRetry', () => {
  it('never retries client errors', () => {
    expect(shouldRetry(0, new ApiError(404, 'NOT_FOUND', 'missing'))).toBe(false)
  })

  it('retries server and network errors a limited number of times', () => {
    const serverError = new ApiError(503, 'SERVICE_UNAVAILABLE', 'down')

    expect(shouldRetry(0, serverError)).toBe(true)
    expect(shouldRetry(1, new TypeError('Failed to fetch'))).toBe(true)
    expect(shouldRetry(2, serverError)).toBe(false)
  })
})
