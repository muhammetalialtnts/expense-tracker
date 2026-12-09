import { ApiError, NETWORK_ERROR_CODE, toApiError, UNKNOWN_ERROR_CODE, unwrap } from './api-client'

function result<T>(status: number, fields: { data?: T; error?: unknown }) {
  return Promise.resolve({ ...fields, response: new Response(null, { status }) })
}

describe('unwrap', () => {
  it('returns the data of a successful response', async () => {
    await expect(unwrap(result(200, { data: { status: 'ok' } }))).resolves.toEqual({
      status: 'ok',
    })
  })

  it('throws an ApiError with the backend error code', async () => {
    const error = { error: { code: 'NOT_FOUND', message: 'Account not found', details: null } }

    await expect(unwrap(result(404, { error }))).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'NOT_FOUND',
      message: 'Account not found',
    })
  })

  it('maps a network failure to NETWORK_ERROR', async () => {
    const failing = Promise.reject(new TypeError('Failed to fetch'))

    await expect(unwrap(failing)).rejects.toMatchObject({ status: 0, code: NETWORK_ERROR_CODE })
  })
})

describe('toApiError', () => {
  it('keeps validation details', () => {
    const details = [{ field: 'body.amount', message: 'required', type: 'missing' }]
    const error = toApiError(422, {
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details },
    })

    expect(error.details).toEqual(details)
    expect(error.isClientError).toBe(true)
  })

  it('falls back to UNKNOWN_ERROR for unexpected bodies', () => {
    const error = toApiError(502, '<html>Bad gateway</html>')

    expect(error).toBeInstanceOf(ApiError)
    expect(error.code).toBe(UNKNOWN_ERROR_CODE)
    expect(error.isClientError).toBe(false)
  })
})
