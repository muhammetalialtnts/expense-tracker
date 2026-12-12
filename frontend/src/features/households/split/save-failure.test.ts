import { ApiError } from '@/lib/api-client'

import { describeSplitFailure } from './save-failure'
import type { SaveOutcome } from './split-save'

type FailedSave = Extract<SaveOutcome, { ok: false }>

function failure(overrides: Partial<FailedSave>): FailedSave {
  return {
    ok: false,
    step: 'save_split',
    error: new ApiError(422, 'INVALID_SPLIT', 'Raw English server text'),
    transaction: null,
    isNew: false,
    splitLeftover: 'unchanged',
    ...overrides,
  }
}

describe('describeSplitFailure', () => {
  it('tells the person the transaction exists when only the split of a new one failed', () => {
    const message = describeSplitFailure(failure({ isNew: true }))

    expect(message).toContain('The transaction was added')
    expect(message).toContain('It is not split yet')
    expect(message).not.toContain('Raw English server text')
  })

  it('says the changes were saved when only the new split failed', () => {
    expect(describeSplitFailure(failure({}))).toContain('Your changes were saved')
  })

  it('says what became of the old split when the rest failed', () => {
    const describeLeftover = (
      step: FailedSave['step'],
      splitLeftover: FailedSave['splitLeftover'],
    ) => describeSplitFailure(failure({ step, splitLeftover }))

    expect(describeLeftover('update', 'removed')).toContain('The split was removed')
    expect(describeLeftover('update', 'equal')).toContain('now shared equally')
    expect(describeLeftover('save_split', 'equal')).toContain('everyone has an equal share')
    expect(describeLeftover('make_equal', 'unchanged')).toContain('Nothing was changed')
  })

  it('says nothing changed when removing the split failed', () => {
    expect(describeSplitFailure(failure({ step: 'remove_split' }))).toContain('Nothing was changed')
  })

  it('leaves a failure of the transaction alone to the form', () => {
    expect(describeSplitFailure(failure({ step: 'create' }))).toBeNull()
    expect(describeSplitFailure(failure({ step: 'update' }))).toBeNull()
  })

  it('explains a refused currency change in plain words', () => {
    const error = new ApiError(409, 'SPLIT_CURRENCY_MISMATCH', 'Raw')
    const message = describeSplitFailure(failure({ step: 'remove_split', error }))

    expect(message).toContain('can’t change currency')
  })
})
