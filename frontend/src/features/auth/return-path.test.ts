import { getReturnPath, HOME_PATH, toReturnState } from './return-path'

describe('toReturnState', () => {
  it('keeps the path, query and hash', () => {
    expect(toReturnState({ pathname: '/transactions', search: '?page=2', hash: '#top' })).toEqual({
      from: '/transactions?page=2#top',
    })
  })
})

describe('getReturnPath', () => {
  it.each([
    ['/budgets', '/budgets'],
    ['/transactions?page=2', '/transactions?page=2'],
  ])('returns the in-app path %s', (from, expected) => {
    expect(getReturnPath({ from })).toBe(expected)
  })

  it.each([
    ['no state', null],
    ['a non-object', 'budgets'],
    ['a missing from', {}],
    ['a non-string from', { from: 42 }],
    ['a relative path', { from: 'budgets' }],
    ['an absolute URL', { from: 'https://evil.example' }],
    ['a protocol-relative URL', { from: '//evil.example' }],
    ['a backslash host', { from: '/\\evil.example' }],
    ['the login page', { from: '/login' }],
    ['the register page', { from: '/register' }],
  ])('falls back to home for %s', (_label, state) => {
    expect(getReturnPath(state)).toBe(HOME_PATH)
  })
})
