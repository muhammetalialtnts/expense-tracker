import { buildInviteLink, readInviteToken } from './invite-link'

describe('invite links', () => {
  it('puts the token in the fragment so it never reaches a server', () => {
    const link = buildInviteLink('https://app.example.com', 'abc-123_XYZ')
    const url = new URL(link)

    expect(url.pathname).toBe('/households/join')
    expect(url.search).toBe('')
    expect(url.hash).toBe('#abc-123_XYZ')
  })

  it('reads the token back from the fragment', () => {
    expect(readInviteToken('#abc-123_XYZ')).toBe('abc-123_XYZ')
  })

  it.each(['', '#'])('finds no token in %j', (hash) => {
    expect(readInviteToken(hash)).toBeNull()
  })
})
