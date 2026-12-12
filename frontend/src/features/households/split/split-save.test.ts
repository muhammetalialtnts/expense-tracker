import type { Transaction, TransactionCreate, TransactionUpdate } from '@/features/transactions/api'

import type { Split, SplitWrite } from '../split-api'
import {
  isSameSplit,
  type SaveOutcome,
  type SaveRequest,
  saveTransactionWithSplit,
  type SplitSaveOperations,
} from './split-save'

const HOUSEHOLD = 'h1'
const A = '00000000-0000-4000-8000-000000000001'
const B = '00000000-0000-4000-8000-000000000002'

const transaction = { id: 't1', amount_minor: 1000 } as Transaction
const createdTransaction = { id: 'new-1', amount_minor: 1000 } as Transaction
const createBody = { type: 'expense', amount_minor: 1000 } as TransactionCreate

function makeSplit(mode: 'equal' | 'exact', amounts: [number, number] = [500, 500]): Split {
  return {
    household_id: HOUSEHOLD,
    description: 'Groceries',
    split_mode: mode,
    shares: [
      { member_id: A, amount_minor: amounts[0] },
      { member_id: B, amount_minor: amounts[1] },
    ],
  } as Split
}

const equalBody: SplitWrite = {
  household_id: HOUSEHOLD,
  description: 'Groceries',
  split_mode: 'equal',
  member_ids: [A, B],
}

/** Operations that record the order they ran in and can be told to fail. */
function makeOperations(failAt?: keyof SplitSaveOperations) {
  const calls: string[] = []
  const run = async <T>(
    name: keyof SplitSaveOperations,
    result: T,
    label: string = name,
  ): Promise<T> => {
    await Promise.resolve()
    calls.push(label)
    if (name === failAt) throw new Error(`${name} failed`)
    return result
  }
  const operations: SplitSaveOperations = {
    createTransaction: () => run('createTransaction', createdTransaction),
    updateTransaction: () => run('updateTransaction', { ...transaction, amount_minor: 2000 }),
    saveSplit: (_, body) => run('saveSplit', undefined, `saveSplit ${body.split_mode}`),
    removeSplit: () => run('removeSplit', undefined),
  }
  return { operations, calls }
}

function request(overrides: Partial<SaveRequest>): SaveRequest {
  return {
    transaction,
    createBody,
    changes: {},
    existingSplit: null,
    intent: { kind: 'untouched' },
    ...overrides,
  }
}

const amountChange: TransactionUpdate = { amount_minor: 2000 }

describe('saveTransactionWithSplit when adding', () => {
  it('creates the transaction, then splits it', async () => {
    const { operations, calls } = makeOperations()

    const outcome = await saveTransactionWithSplit(
      request({ transaction: null, intent: { kind: 'on', body: equalBody } }),
      operations,
    )

    expect(calls).toEqual(['createTransaction', 'saveSplit equal'])
    expect(outcome).toEqual({ ok: true, transaction: createdTransaction })
  })

  it('does not call the split API when the split is off', async () => {
    const { operations, calls } = makeOperations()

    await saveTransactionWithSplit(
      request({ transaction: null, intent: { kind: 'off' } }),
      operations,
    )

    expect(calls).toEqual(['createTransaction'])
  })

  it('hands back the created transaction when only the split fails, so it is never created twice', async () => {
    const { operations, calls } = makeOperations('saveSplit')

    const outcome = await saveTransactionWithSplit(
      request({ transaction: null, intent: { kind: 'on', body: equalBody } }),
      operations,
    )

    expect(calls).toEqual(['createTransaction', 'saveSplit equal'])
    expect(outcome).toMatchObject({
      ok: false,
      step: 'save_split',
      transaction: createdTransaction,
      isNew: true,
    })

    // Saving again continues with that transaction: no second create.
    const retry = makeOperations()
    const second = await saveTransactionWithSplit(
      request({
        transaction: (outcome as { transaction: Transaction }).transaction,
        intent: { kind: 'on', body: equalBody },
      }),
      retry.operations,
    )
    expect(retry.calls).toEqual(['saveSplit equal'])
    expect(second.ok).toBe(true)
  })

  it('reports nothing created when the transaction itself fails', async () => {
    const { operations, calls } = makeOperations('createTransaction')

    const outcome = await saveTransactionWithSplit(
      request({ transaction: null, intent: { kind: 'on', body: equalBody } }),
      operations,
    )

    expect(calls).toEqual(['createTransaction'])
    expect(outcome).toMatchObject({ ok: false, step: 'create', transaction: null })
  })
})

describe('saveTransactionWithSplit when editing', () => {
  const run = async (overrides: Partial<SaveRequest>, failAt?: keyof SplitSaveOperations) => {
    const { operations, calls } = makeOperations(failAt)
    const outcome: SaveOutcome = await saveTransactionWithSplit(request(overrides), operations)
    return { outcome, calls }
  }

  it('leaves an unloaded split alone, even when the amount changes', async () => {
    const { calls } = await run({ changes: amountChange, intent: { kind: 'untouched' } })

    expect(calls).toEqual(['updateTransaction'])
  })

  it('lets an equal split follow a new amount by itself', async () => {
    const { calls } = await run({
      changes: amountChange,
      existingSplit: makeSplit('equal'),
      intent: { kind: 'on', body: equalBody },
    })

    expect(calls).toEqual(['updateTransaction'])
  })

  it('makes an exact split equal while the amount changes, never removing it', async () => {
    const exactBody: SplitWrite = {
      household_id: HOUSEHOLD,
      description: 'Groceries',
      split_mode: 'exact',
      shares: [
        { member_id: A, amount_minor: 1500 },
        { member_id: B, amount_minor: 500 },
      ],
    }

    const { calls, outcome } = await run({
      changes: amountChange,
      existingSplit: makeSplit('exact'),
      intent: { kind: 'on', body: exactBody },
    })

    expect(calls).toEqual(['saveSplit equal', 'updateTransaction', 'saveSplit exact'])
    expect(outcome.ok).toBe(true)
  })

  it('removes the split before the change when the person turns it off', async () => {
    const { calls } = await run({
      changes: amountChange,
      existingSplit: makeSplit('exact'),
      intent: { kind: 'off' },
    })

    expect(calls).toEqual(['removeSplit', 'updateTransaction'])
  })

  it('says the split is gone when the change fails after it was turned off', async () => {
    const { outcome, calls } = await run(
      { changes: amountChange, existingSplit: makeSplit('exact'), intent: { kind: 'off' } },
      'updateTransaction',
    )

    expect(calls).toEqual(['removeSplit', 'updateTransaction'])
    expect(outcome).toMatchObject({
      ok: false,
      step: 'update',
      splitLeftover: 'removed',
      transaction: null,
    })
  })

  const exactWithNewAmount = {
    changes: amountChange,
    existingSplit: makeSplit('exact', [700, 300]),
    intent: { kind: 'on', body: equalBody },
  } satisfies Partial<SaveRequest>

  it('puts the exact shares back when the change fails', async () => {
    const { operations, calls } = makeOperations('updateTransaction')
    const saveSplit = vi.spyOn(operations, 'saveSplit')

    const outcome = await saveTransactionWithSplit(request(exactWithNewAmount), operations)

    expect(calls).toEqual(['saveSplit equal', 'updateTransaction', 'saveSplit exact'])
    expect(saveSplit).toHaveBeenLastCalledWith('t1', {
      household_id: HOUSEHOLD,
      description: 'Groceries',
      split_mode: 'exact',
      shares: [
        { member_id: A, amount_minor: 700 },
        { member_id: B, amount_minor: 300 },
      ],
    })
    expect(outcome).toMatchObject({ ok: false, step: 'update', splitLeftover: 'unchanged' })
  })

  it('says the expense is shared equally when the shares cannot be put back', async () => {
    const { operations } = makeOperations('updateTransaction')
    vi.spyOn(operations, 'saveSplit')
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('offline'))

    const outcome = await saveTransactionWithSplit(request(exactWithNewAmount), operations)

    expect(outcome).toMatchObject({ ok: false, step: 'update', splitLeftover: 'equal' })
  })

  it('changes nothing when the split cannot be made equal', async () => {
    const { outcome, calls } = await run(exactWithNewAmount, 'saveSplit')

    expect(calls).toEqual(['saveSplit equal'])
    expect(outcome).toMatchObject({ ok: false, step: 'make_equal', splitLeftover: 'unchanged' })
  })

  it('stops at once when removing the split fails', async () => {
    const { outcome, calls } = await run(
      { changes: amountChange, existingSplit: makeSplit('exact'), intent: { kind: 'off' } },
      'removeSplit',
    )

    expect(calls).toEqual(['removeSplit'])
    expect(outcome).toMatchObject({ ok: false, step: 'remove_split', splitLeftover: 'unchanged' })
  })

  it('changes the transaction, then splits one that was not split', async () => {
    const { calls } = await run({
      changes: amountChange,
      intent: { kind: 'on', body: equalBody },
    })

    expect(calls).toEqual(['updateTransaction', 'saveSplit equal'])
  })

  it('reports the saved changes when only the new split fails', async () => {
    const { outcome } = await run(
      { changes: amountChange, intent: { kind: 'on', body: equalBody } },
      'saveSplit',
    )

    expect(outcome).toMatchObject({
      ok: false,
      step: 'save_split',
      isNew: false,
      transaction: { amount_minor: 2000 },
    })
  })

  it('does nothing when nothing changed', async () => {
    const { calls } = await run({
      existingSplit: makeSplit('equal'),
      intent: { kind: 'on', body: equalBody },
    })

    expect(calls).toEqual([])
  })

  it('replaces a split whose people changed', async () => {
    const { calls } = await run({
      existingSplit: makeSplit('equal'),
      intent: { kind: 'on', body: { ...equalBody, member_ids: [A] } },
    })

    expect(calls).toEqual(['saveSplit equal'])
  })

  it('does not touch a split when only the date changes and the split stays', async () => {
    const { calls } = await run({
      changes: { occurred_on: '2026-12-01' },
      existingSplit: makeSplit('exact'),
      intent: {
        kind: 'on',
        body: {
          household_id: HOUSEHOLD,
          description: 'Groceries',
          split_mode: 'exact',
          shares: [
            { member_id: B, amount_minor: 500 },
            { member_id: A, amount_minor: 500 },
          ],
        },
      },
    })

    expect(calls).toEqual(['updateTransaction'])
  })

  it('lets the server refuse a currency change of a split transaction, touching nothing', async () => {
    const { outcome, calls } = await run(
      {
        changes: { account_id: 'other-account' },
        existingSplit: makeSplit('equal'),
        intent: { kind: 'on', body: equalBody },
      },
      'updateTransaction',
    )

    expect(calls).toEqual(['updateTransaction'])
    expect(outcome).toMatchObject({ ok: false, step: 'update', splitLeftover: 'unchanged' })
  })
})

describe('isSameSplit', () => {
  it('ignores the order of people', () => {
    expect(isSameSplit(makeSplit('equal'), { ...equalBody, member_ids: [B, A] })).toBe(true)
  })

  it('notices another description, household or mode', () => {
    expect(isSameSplit(makeSplit('equal'), { ...equalBody, description: 'Other' })).toBe(false)
    expect(isSameSplit(makeSplit('equal'), { ...equalBody, household_id: 'h2' })).toBe(false)
    expect(
      isSameSplit(makeSplit('equal'), {
        ...equalBody,
        split_mode: 'exact',
        member_ids: undefined,
        shares: [],
      }),
    ).toBe(false)
  })
})
