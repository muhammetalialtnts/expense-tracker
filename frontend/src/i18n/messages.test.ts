import { LANGUAGES } from './language'
import { MESSAGES } from './messages'

/** Every text in a dictionary, calling messages that take values with sample ones. */
function collectTexts(value: unknown, path: string): [string, string][] {
  if (typeof value === 'string') return [[path, value]]
  if (typeof value === 'function') {
    const sample = Array.from({ length: value.length }, (_, index) => `x${String(index)}`)
    return [[path, String((value as (...args: string[]) => unknown)(...sample))]]
  }
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => collectTexts(child, `${path}.${key}`))
  }
  return []
}

describe('dictionaries', () => {
  it.each(LANGUAGES)('has no empty text in %s', (language) => {
    const empty = collectTexts(MESSAGES[language], language).filter(
      ([, text]) => text.trim() === '',
    )

    expect(empty).toEqual([])
  })

  it('translates the Turkish texts instead of copying the English ones', () => {
    const english = new Map(collectTexts(MESSAGES.en, ''))
    const copied = collectTexts(MESSAGES.tr, '').filter(
      ([path, text]) => english.get(path) === text && /[a-z]{4}/i.test(text),
    )

    // The app's name, and words that are the same in both languages.
    const allowed = new Set([
      '.shell.appName',
      '.dashboard.kpi.net',
      '.transactions.types.transfer',
      '.transactions.typeNouns.transfer',
      '.transactions.table.transfer',
    ])
    expect(copied.filter(([path]) => !allowed.has(path))).toEqual([])
  })
})
