import { amountLeftToShare, compareMemberIds, splitEqually } from './split-math'

const A = '00000000-0000-4000-8000-000000000001'
const B = '00000000-0000-4000-8000-000000000002'
const C = '00000000-0000-4000-8000-000000000003'

const amounts = (shares: ReturnType<typeof splitEqually>) =>
  shares.map((share) => share.amountMinor)

describe('compareMemberIds', () => {
  it('orders ids as numbers, ignoring case and dashes', () => {
    expect(compareMemberIds(A, B)).toBe(-1)
    expect(compareMemberIds(B, A)).toBe(1)
    expect(compareMemberIds(A, A.toUpperCase())).toBe(0)
    expect(compareMemberIds('ffffffff-0000-4000-8000-000000000000', A)).toBe(1)
  })
})

describe('splitEqually', () => {
  it('splits evenly when the amount divides', () => {
    expect(amounts(splitEqually(900, [A, B, C]))).toEqual([300, 300, 300])
  })

  it('gives the leftover minor units to the smallest ids, not to the first listed', () => {
    // 1000 / 3 = 333 and 1 left over: it goes to A, the smallest id, wherever A is in the list.
    expect(amounts(splitEqually(1000, [C, B, A]))).toEqual([333, 333, 334])
    expect(amounts(splitEqually(1000, [A, B, C]))).toEqual([334, 333, 333])
  })

  it('gives two leftovers to the two smallest ids', () => {
    expect(amounts(splitEqually(1001, [C, A, B]))).toEqual([333, 334, 334])
  })

  it('keeps the shares adding up to the amount', () => {
    for (const amount of [1, 2, 5, 99, 100_001]) {
      const total = splitEqually(amount, [A, B, C]).reduce((sum, s) => sum + s.amountMinor, 0)
      expect(total).toBe(amount)
    }
  })

  it('gives zero to the larger ids when there is less than one unit each', () => {
    expect(amounts(splitEqually(2, [A, B, C]))).toEqual([1, 1, 0])
  })

  it('returns nothing for nobody', () => {
    expect(splitEqually(100, [])).toEqual([])
  })
})

describe('amountLeftToShare', () => {
  it('is what is missing, or negative when over', () => {
    expect(amountLeftToShare(1000, [300, 300])).toBe(400)
    expect(amountLeftToShare(1000, [600, 600])).toBe(-200)
    expect(amountLeftToShare(1000, [500, 500])).toBe(0)
  })
})
