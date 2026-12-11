import { Link } from 'react-router'

import { Button } from '@/components/ui/button'

import { useMessages } from '@/i18n/language-context'

export function NotFoundPage() {
  const { notFound } = useMessages().shell
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">{notFound.title}</h1>
      <p className="text-muted-foreground">{notFound.description}</p>
      <Button asChild>
        <Link to="/">{notFound.backToDashboard}</Link>
      </Button>
    </div>
  )
}
