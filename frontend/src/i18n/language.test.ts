import {
  detectLanguage,
  LANGUAGE_STORAGE_KEY,
  readInitialLanguage,
  storeLanguage,
} from './language'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial))
  return {
    get length() {
      return values.size
    },
    clear: () => {
      values.clear()
    },
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key)
    },
    setItem: (key, value) => {
      values.set(key, value)
    },
  }
}

function blockedStorage(): Storage {
  const fail = () => {
    throw new DOMException('Blocked', 'SecurityError')
  }
  const storage = memoryStorage()
  storage.getItem = fail
  storage.setItem = fail
  return storage
}

describe('detectLanguage', () => {
  it.each([
    [['tr-TR', 'en-US'], 'tr'],
    [['TR'], 'tr'],
    [['de-DE', 'tr'], 'tr'],
    [['en-GB'], 'en'],
    [['de-DE', 'fr-FR'], 'en'],
    [[], 'en'],
  ])('picks the first supported language in %j → %s', (preferred, expected) => {
    expect(detectLanguage(preferred)).toBe(expected)
  })
})

describe('readInitialLanguage', () => {
  it('prefers a saved choice over the browser language', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])

    expect(readInitialLanguage(memoryStorage({ [LANGUAGE_STORAGE_KEY]: 'tr' }))).toBe('tr')
  })

  it('uses the browser language when nothing valid is saved', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['tr-TR'])

    expect(readInitialLanguage(memoryStorage())).toBe('tr')
    expect(readInitialLanguage(memoryStorage({ [LANGUAGE_STORAGE_KEY]: 'klingon' }))).toBe('tr')
  })

  it('falls back to the browser language when storage is blocked', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['tr-TR'])

    expect(readInitialLanguage(blockedStorage())).toBe('tr')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })
})

describe('storeLanguage', () => {
  it('saves the choice', () => {
    const storage = memoryStorage()

    storeLanguage('tr', storage)

    expect(storage.getItem(LANGUAGE_STORAGE_KEY)).toBe('tr')
  })

  it('ignores storage that is blocked', () => {
    expect(() => {
      storeLanguage('tr', blockedStorage())
    }).not.toThrow()
  })
})
