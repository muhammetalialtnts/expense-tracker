import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface PlaceholderPageProps {
  title: string
  description: string
  plannedIn: string
}

/** Stand-in for pages that later tasks build; the route is replaced when the real page lands. */
export function PlaceholderPage({ title, description, plannedIn }: PlaceholderPageProps) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Coming soon</CardTitle>
          <CardDescription>This page is built in task {plannedIn}.</CardDescription>
        </CardHeader>
      </Card>
    </div>
  )
}
