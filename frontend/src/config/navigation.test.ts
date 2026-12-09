import { isNavItemActive } from './navigation'

describe('isNavItemActive', () => {
  it.each([
    ['/', '/', true],
    ['/transactions', '/', false],
    ['/transactions', '/transactions', true],
    ['/transactions/123', '/transactions', true],
    ['/transactions-archive', '/transactions', false],
  ])('pathname %s with item %s → %s', (pathname, itemPath, expected) => {
    expect(isNavItemActive(pathname, itemPath)).toBe(expected)
  })
})
