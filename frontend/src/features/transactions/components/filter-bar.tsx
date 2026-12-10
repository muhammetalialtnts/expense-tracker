import { Search, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'

import { getCategoryLabels, TYPE_LABELS } from '../transaction-display'
import {
  hasActiveFilters,
  SEARCH_MAX_LENGTH,
  TRANSACTION_TYPES,
  type TransactionFilters,
} from '../transaction-filters'
import { DateRangeFilter } from './date-range-filter'
import { FilterSelect } from './filter-select'

/** Wait this long after the last keystroke before searching, so typing doesn't fire a request per letter. */
const SEARCH_DEBOUNCE_MS = 300

const TYPE_OPTIONS = TRANSACTION_TYPES.map((type) => ({ value: type, label: TYPE_LABELS[type] }))

interface FilterBarProps {
  filters: TransactionFilters
  accounts: readonly Account[]
  categories: readonly Category[]
  onChange: (change: Partial<Omit<TransactionFilters, 'page'>>) => void
  onClear: () => void
}

export function FilterBar({ filters, accounts, categories, onChange, onClear }: FilterBarProps) {
  const [search, setSearch] = useState(filters.search ?? '')
  const [appliedSearch, setAppliedSearch] = useState(filters.search)
  // Follow the URL when it changes from outside (back button, "Clear filters").
  if (filters.search !== appliedSearch) {
    setAppliedSearch(filters.search)
    setSearch(filters.search ?? '')
  }

  useEffect(() => {
    const trimmed = search.trim()
    if (trimmed === (filters.search ?? '')) return
    const timer = setTimeout(() => {
      onChange({ search: trimmed || undefined })
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [search, filters.search, onChange])

  const accountOptions = useMemo(
    () => accounts.map((account) => ({ value: account.id, label: account.name })),
    [accounts],
  )
  const categoryOptions = useMemo(() => {
    const labels = getCategoryLabels(categories)
    return categories.map((category) => ({
      value: category.id,
      label: labels.get(category.id) ?? category.name,
    }))
  }, [categories])

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <InputGroup className="sm:w-64">
        <InputGroupAddon>
          <Search aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          aria-label="Search payee and note"
          placeholder="Search payee or note…"
          maxLength={SEARCH_MAX_LENGTH}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
          }}
        />
      </InputGroup>
      <DateRangeFilter dateFrom={filters.dateFrom} dateTo={filters.dateTo} onChange={onChange} />
      <FilterSelect
        label="Type"
        allLabel="All types"
        value={filters.type}
        options={TYPE_OPTIONS}
        onChange={(type) => {
          onChange({
            type: TRANSACTION_TYPES.find((candidate) => candidate === type),
          })
        }}
      />
      <FilterSelect
        label="Account"
        allLabel="All accounts"
        value={filters.accountId}
        options={accountOptions}
        onChange={(accountId) => {
          onChange({ accountId })
        }}
      />
      <FilterSelect
        label="Category"
        allLabel="All categories"
        value={filters.categoryId}
        options={categoryOptions}
        onChange={(categoryId) => {
          onChange({ categoryId })
        }}
      />
      {hasActiveFilters(filters) ? (
        <Button variant="ghost" onClick={onClear}>
          <X aria-hidden />
          Clear filters
        </Button>
      ) : null}
    </div>
  )
}
