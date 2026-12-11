import { ChartNoAxesColumn } from 'lucide-react'
import type { ReactNode } from 'react'

import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { cn } from '@/lib/utils'
import { useMessages } from '@/i18n/language-context'

export interface ChartTableColumn<Row> {
  header: string
  cell: (row: Row) => ReactNode
}

interface ChartFigureProps<Row> {
  /** Names the chart for assistive technology and captions its data table. */
  title: string
  isEmpty: boolean
  emptyMessage: string
  /** The same data as a table, visually hidden: the chart's text alternative. */
  rows: readonly Row[]
  columns: readonly ChartTableColumn<Row>[]
  rowKey: (row: Row) => string
  className?: string
  children: ReactNode
}

/**
 * Frame shared by every chart: an accessible `<figure>`, the empty state, and a screen-reader-only
 * table with the exact values (the SVG itself is not readable by assistive technology).
 */
export function ChartFigure<Row>({
  title,
  isEmpty,
  emptyMessage,
  rows,
  columns,
  rowKey,
  className,
  children,
}: ChartFigureProps<Row>) {
  const { charts } = useMessages()
  if (isEmpty) {
    return (
      <Empty className={cn('border', className)} role="figure" aria-label={title}>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ChartNoAxesColumn aria-hidden />
          </EmptyMedia>
          <EmptyTitle>{charts.noData}</EmptyTitle>
          <EmptyDescription>{emptyMessage}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <figure aria-label={title} className={cn('m-0 w-full', className)}>
      <div aria-hidden>{children}</div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.header} scope="col">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td key={column.header}>{column.cell(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
