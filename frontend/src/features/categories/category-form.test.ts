import type { Category } from './api'
import {
  categoryFormSchema,
  getParentOptions,
  getReplacementOptions,
  groupCategories,
  TOP_LEVEL,
  toCategoryCreate,
  toCategoryFormValues,
  toCategoryUpdate,
} from './category-form'

let nextId = 0

function makeCategory(overrides: Partial<Category>): Category {
  nextId += 1
  return {
    id: `00000000-0000-4000-8000-${String(nextId).padStart(12, '0')}`,
    name: 'Food',
    kind: 'expense',
    color: '#f97316',
    icon: 'utensils',
    parent_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const food = makeCategory({ name: 'Food' })
const groceries = makeCategory({ name: 'Groceries', parent_id: food.id })
const rent = makeCategory({ name: 'Rent', icon: 'house' })
const salary = makeCategory({ name: 'Salary', kind: 'income' })
const all = [food, groceries, rent, salary]

describe('categoryFormSchema', () => {
  const valid = {
    name: 'Food',
    kind: 'expense',
    color: '#f97316',
    icon: 'utensils',
    parent: TOP_LEVEL,
  }

  it('accepts a complete category', () => {
    expect(categoryFormSchema.safeParse(valid).success).toBe(true)
  })

  it('rejects a blank name, a bad colour and a bad icon name', () => {
    const result = categoryFormSchema.safeParse({
      ...valid,
      name: ' ',
      color: 'red',
      icon: 'Bad Icon',
    })

    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(['name', 'color', 'icon'])
  })
})

describe('form values', () => {
  it('starts a new category at the top level of the chosen kind', () => {
    expect(toCategoryFormValues(null, 'income')).toMatchObject({
      kind: 'income',
      parent: TOP_LEVEL,
    })
  })

  it('creates with parent_id null for the top level', () => {
    const values = toCategoryFormValues(rent, 'expense')

    expect(toCategoryCreate(values)).toEqual({
      name: 'Rent',
      kind: 'expense',
      color: '#f97316',
      icon: 'house',
      parent_id: null,
    })
  })

  it('updates only what changed, never the kind', () => {
    const values = toCategoryFormValues(groceries, 'expense')

    expect(toCategoryUpdate(values, groceries)).toEqual({})
    expect(
      toCategoryUpdate({ ...values, kind: 'income', icon: 'shopping-cart' }, groceries),
    ).toEqual({
      icon: 'shopping-cart',
    })
    expect(toCategoryUpdate({ ...values, parent: TOP_LEVEL }, groceries)).toEqual({
      parent_id: null,
    })
  })
})

describe('groupCategories', () => {
  it('nests subcategories under their parent, per kind', () => {
    expect(groupCategories(all, 'expense')).toEqual([
      { category: food, children: [groceries] },
      { category: rent, children: [] },
    ])
    expect(groupCategories(all, 'income')).toEqual([{ category: salary, children: [] }])
  })

  it('shows a subcategory whose parent is missing at the top level', () => {
    const orphan = makeCategory({ name: 'Orphan', parent_id: salary.id, kind: 'expense' })

    expect(groupCategories([orphan], 'expense')).toEqual([{ category: orphan, children: [] }])
  })
})

describe('options', () => {
  it('offers top-level categories of the same kind as parents, not itself', () => {
    expect(getParentOptions(all, 'expense', rent)).toEqual([food])
    expect(getParentOptions(all, 'expense', null)).toEqual([food, rent])
  })

  it('offers same-kind categories other than itself as replacements', () => {
    expect(getReplacementOptions(all, rent)).toEqual([food, groceries])
    expect(getReplacementOptions(all, salary)).toEqual([])
  })
})
