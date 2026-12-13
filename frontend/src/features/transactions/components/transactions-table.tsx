import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  EllipsisVertical,
  Paperclip,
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
import { TagBadges } from '@/features/tags/components/tag-badges'
import { formatIsoDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

import type { Transaction, TransactionSort } from '../api'
import { formatTransactionAmount } from '../transaction-display'
import { useMessages } from '@/i18n/language-context'
import type { Messages } from '@/i18n/messages'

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

function makeColumns(
  context: TableContext,
  text: Messages['transactions']['table'],
  common: Messages['common'],
) {
  const { accountNames, categoryLabels, sort, onSort, onEdit, onDelete } = context
  const unknown = text.unknown
  const accountName = (id: string | null) => (id ? (accountNames.get(id) ?? unknown) : unknown)
  return helper.columns([
    helper.accessor('occurred_on', {
      id: 'occurred_on',
      header: () => (
        <SortButton label={text.date} column="occurred_on" sort={sort} onSort={onSort} />
      ),
      cell: (info) => <span className="whitespace-nowrap">{formatIsoDate(info.getValue())}</span>,
    }),
    helper.display({
      id: 'description',
      header: text.description,
      cell: ({ row }) => {
        const { payee, note, tags, receipt_count: receiptCount } = row.original
        return (
          <div className="max-w-64">
            <div className="truncate">{payee ?? (note ? null : '—')}</div>
            {note ? <div className="truncate text-xs text-muted-foreground">{note}</div> : null}
            <TagBadges tags={tags} />
            {receiptCount > 0 ? (
              <div
                className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                title={text.receiptCount(receiptCount)}
              >
                <Paperclip className="size-3" aria-hidden />
                <span aria-hidden>{receiptCount}</span>
                <span className="sr-only">{text.receiptCount(receiptCount)}</span>
              </div>
            ) : null}
          </div>
        )
      },
    }),
    helper.display({
      id: 'category',
      header: text.category,
      cell: ({ row }) => {
        const { category_id: categoryId } = row.original
        if (row.original.type === 'transfer') {
          return <span className="text-muted-foreground">{text.transfer}</span>
        }
        if (row.original.type === 'repayment') {
          return <span className="text-muted-foreground">{text.repayment}</span>
        }
        return categoryId ? (categoryLabels.get(categoryId) ?? unknown) : unknown
      },
    }),
    helper.display({
      id: 'account',
      header: text.account,
      cell: ({ row }) => {
        const { account_id: from, to_account_id: to } = row.original
        if (!to) return accountName(from)
        return (
          <span className="inline-flex items-center gap-1">
            {accountName(from)}
            <ArrowRight className="size-3" aria-label={text.to} />
            {accountName(to)}
          </span>
        )
      },
    }),
    helper.accessor('amount_minor', {
      id: 'amount',
      header: () => (
        <div className="text-end">
          <SortButton label={text.amount} column="amount" sort={sort} onSort={onSort} />
        </div>
      ),
      cell: ({ row }) => (
        <div
          className={cn(
            'text-end font-medium whitespace-nowrap tabular-nums',
            row.original.type === 'income' && 'text-emerald-700 dark:text-emerald-400',
          )}
        >
          {formatTransactionAmount(row.original)}
        </div>
      ),
    }),
    helper.display({
      id: 'actions',
      header: () => <span className="sr-only">{text.actions}</span>,
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={text.rowActions}>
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
              {common.edit}
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                onDelete(row.original)
              }}
            >
              <Trash2 aria-hidden />
              {common.delete}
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
  const { common, transactions: text } = useMessages()
  const columns = useMemo(
    () =>
      makeColumns(
        { accountNames, categoryLabels, sort, onSort, onEdit, onDelete },
        text.table,
        common,
      ),
    [accountNames, categoryLabels, sort, onSort, onEdit, onDelete, text.table, common],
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
