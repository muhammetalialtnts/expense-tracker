import { findTagByName, tagNameKey } from './tag-name'

describe('tagNameKey', () => {
  it.each(['Holiday', 'holiday', '  HOLIDAY '])('ignores case and outer spaces: %s', (name) => {
    expect(tagNameKey(name)).toBe('holiday')
  })

  it.each(['Iş', 'iş', 'İş', 'ış', 'IŞ'])(
    'treats the Turkish i variants as one letter: %s',
    (name) => {
      expect(tagNameKey(name)).toBe('iş')
    },
  )

  it('matches composed and decomposed letters', () => {
    expect(tagNameKey('Cafe\u0301')).toBe(tagNameKey('Caf\u00e9'))
  })
})

describe('findTagByName', () => {
  const tags = [{ name: 'Work' }, { name: 'İş' }]

  it('finds a tag whatever the case', () => {
    expect(findTagByName(tags, 'work')).toBe(tags[0])
    expect(findTagByName(tags, 'ış')).toBe(tags[1])
  })

  it('returns nothing for a new name', () => {
    expect(findTagByName(tags, 'Trip')).toBeUndefined()
  })
})
