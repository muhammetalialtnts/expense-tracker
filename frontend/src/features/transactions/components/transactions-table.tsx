import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  EllipsisVertical,
  Pencil,
  Trash2,
} from 'lucide-react'
import { useMemo } from 'react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatIsoDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

import type { Transaction, TransactionSort } from '../api'
import { formatTransactionAmount } from '../transaction-display'

/** Sorting and paging happen on the server, so the table needs no optional features. */
const features = tableFeatures({})
const helper = createColumnHelper<typeof features, Transaction>()

type SortableColumn = 'occurred_on' | 'amount'

interface TableContext {
  accountNames: ReadonlyMap<string, string>
  categoryLabels: ReadonlyMap<string, string>
  sort: TransactionSort
  onSort: (column: SortableColumn) => void
  onEdit: (transaction: Transaction) => void
  onDelete: (transaction: Transaction) => void
}

const UNKNOWN = 'Unknown'

function ariaSort(sort: TransactionSort, column: SortableColumn) {
  if (sort === column) return 'ascending'
  if (sort === `-${column}`) return 'descending'
  return 'none'
}

function SortButton({
  label,
  column,
  sort,
  onSort,
}: {
  label: string
  column: SortableColumn
  sort: TransactionSort
  onSort: TableContext['onSort']
}) {
  const direction = ariaSort(sort, column)
  const Icon =
    direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown
  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ms-2"
      onClick={() => {
        onSort(column)
      }}
    >
      {label}
      <Icon className={cn(direction === 'none' && 'opacity-50')} aria-hidden />
    </Button>
  )
}

function makeColumns(context: TableContext) {
  const { accountNames, categoryLabels, sort, onSort, onEdit, onDelete } = context
  const accountName = (id: string | null) => (id ? (accountNames.get(id) ?? UNKNOWN) : UNKNOWN)
  return helper.columns([
    helper.accessor('occurred_on', {
      id: 'occurred_on',
      header: () => <SortButton label="Date" column="occurred_on" sort={sort} onSort={onSort} />,
      cell: (info) => <span className="whitespace-nowrap">{formatIsoDate(info.getValue())}</span>,
    }),
    helper.display({
      id: 'description',
      header: 'Description',
      cell: ({ row }) => {
        const { payee, note } = row.original
        return (
          <div className="max-w-64">
            <div className="truncate">{payee ?? (note ? null : '—')}</div>
            {note ? <div className="truncate text-xs text-muted-foreground">{note}</div> : null}
          </div>
        )
      },
    }),
    helper.display({
      id: 'category',
      header: 'Category',
      cell: ({ row }) => {
        const { category_id: categoryId } = row.original
        if (row.original.type === 'transfer') {
          return <span className="text-muted-foreground">Transfer</span>
        }
        return categoryId ? (categoryLabels.get(categoryId) ?? UNKNOWN) : UNKNOWN
      },
    }),
    helper.display({
      id: 'account',
      header: 'Account',
      cell: ({ row }) => {
        const { account_id: from, to_account_id: to } = row.original
        if (!to) return accountName(from)
        return (
          <span className="inline-flex items-center gap-1">
            {accountName(from)}
            <ArrowRight className="size-3" aria-label="to" />
            {accountName(to)}
          </span>
        )
      },
    }),
    helper.accessor('amount_minor', {
      id: 'amount',
      header: () => (
        <div className="text-end">
          <SortButton label="Amount" column="amount" sort={sort} onSort={onSort} />
        </div>
      ),
      cell: ({ row }) => (
        <div
          className={cn(
            'text-end font-medium whitespace-nowrap tabular-nums',
            row.original.type === 'income' && 'text-emerald-600 dark:text-emerald-400',
          )}
        >
          {formatTransactionAmount(row.original)}
        </div>
      ),
    }),
    helper.display({
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Transaction actions">
              <EllipsisVertical aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={() => {
                onEdit(row.original)
              }}
            >
              <Pencil aria-hidden />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                onDelete(row.original)
              }}
            >
              <Trash2 aria-hidden />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    }),
  ])
}

interface TransactionsTableProps extends TableContext {
  transactions: Transaction[]
}

export function TransactionsTable({ transactions, ...context }: TransactionsTableProps) {
  const { accountNames, categoryLabels, sort, onSort, onEdit, onDelete } = context
  const columns = useMemo(
    () => makeColumns({ accountNames, categoryLabels, sort, onSort, onEdit, onDelete }),
    [accountNames, categoryLabels, sort, onSort, onEdit, onDelete],
  )
  const table = useTable({
    features,
    columns,
    data: transactions,
    getRowId: (transaction) => transaction.id,
  })

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => {
                const sortable = header.column.id === 'occurred_on' || header.column.id === 'amount'
                return (
                  <TableHead
                    key={header.id}
                    aria-sort={
                      sortable ? ariaSort(sort, header.column.id as SortableColumn) : undefined
                    }
                  >
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
