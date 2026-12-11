import type { UseQueryResult } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { useMessages } from '@/i18n/language-context'

interface CardLink {
  to: string
  label: string
}

interface DashboardCardProps {
  title: string
  /** "View all" style link in the header, e.g. to the full page. */
  link?: CardLink
  className?: string
  children: ReactNode
}

/** A titled card on the dashboard grid. */
export function DashboardCard({ title, link, className, children }: DashboardCardProps) {
  return (
    <Card className={cn('min-w-0', className)}>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {link ? (
          <CardAction>
            <Button asChild variant="ghost" size="sm">
              <Link to={link.to}>
                {link.label}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex-1">{children}</CardContent>
    </Card>
  )
}

interface CardLoadingProps {
  label: string
  /** Skeleton rows to draw; a chart uses one tall block instead. */
  rows?: number
  className?: string
}

const DEFAULT_LOADING_ROWS = 3

export function CardLoading({ label, rows = DEFAULT_LOADING_ROWS, className }: CardLoadingProps) {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className={cn('h-8', className)} />
      ))}
    </div>
  )
}

interface CardErrorProps {
  message: string
  onRetry: () => void
}

export function CardError({ message, onRetry }: CardErrorProps) {
  const { common } = useMessages()
  return (
    <div className="flex flex-col items-start gap-3">
      <FormError message={message} />
      <Button variant="outline" size="sm" onClick={onRetry}>
        {common.tryAgain}
      </Button>
    </div>
  )
}

interface QueryContentProps<Data> {
  query: UseQueryResult<Data>
  loadingLabel: string
  errorMessage: string
  loadingRows?: number
  loadingClassName?: string
  children: (data: Data) => ReactNode
}

/**
 * Loading, error or content for one card's query. Each card has its own, so one failing request
 * shows an error in that card only and the rest of the dashboard still works.
 */
export function QueryContent<Data>({
  query,
  loadingLabel,
  errorMessage,
  loadingRows,
  loadingClassName,
  children,
}: QueryContentProps<Data>) {
  if (query.isPending) {
    return <CardLoading label={loadingLabel} rows={loadingRows} className={loadingClassName} />
  }
  if (query.isError) {
    return (
      <CardError
        message={errorMessage}
        onRetry={() => {
          void query.refetch()
        }}
      />
    )
  }
  return children(query.data)
}
