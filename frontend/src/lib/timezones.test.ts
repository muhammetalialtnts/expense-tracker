import { getTimeZones } from './timezones'

describe('getTimeZones', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns the browser time zones sorted', () => {
    const zones = getTimeZones()

    expect(zones).toContain('Europe/Istanbul')
    expect(zones).toContain('America/New_York')
    expect([...zones].sort((a, b) => a.localeCompare(b))).toEqual(zones)
  })

  it('adds UTC when the browser leaves it out', () => {
    vi.spyOn(Intl, 'supportedValuesOf').mockReturnValue(['Europe/London', 'Asia/Tokyo'])

    expect(getTimeZones()).toEqual(['Asia/Tokyo', 'Europe/London', 'UTC'])
  })

  it('does not list UTC twice', () => {
    vi.spyOn(Intl, 'supportedValuesOf').mockReturnValue(['UTC', 'Europe/London'])

    expect(getTimeZones()).toEqual(['Europe/London', 'UTC'])
  })
})
