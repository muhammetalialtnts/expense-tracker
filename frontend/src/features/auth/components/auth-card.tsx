import { Wallet } from 'lucide-react'
import type { ReactNode, Ref } from 'react'

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useMessages } from '@/i18n/language-context'

interface AuthCardProps {
  title: string
  description: string
  children: ReactNode
  footer: ReactNode
  /** Small line above the title, e.g. "Step 2 of 4". */
  eyebrow?: string
  /** Makes the title focusable from code, so a page can move focus there when its content changes. */
  titleRef?: Ref<HTMLHeadingElement>
  /** What the app is for. With it, the app's name is shown large above the card. */
  intro?: string
}

/** Centered card shared by the sign-in and sign-up pages, shown outside the app layout. */
export function AuthCard({
  title,
  description,
  children,
  footer,
  eyebrow,
  titleRef,
  intro,
}: AuthCardProps) {
  const { shell } = useMessages()
  useDocumentTitle(title)
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      {intro ? (
        <div className="flex max-w-sm flex-col items-center gap-3 text-center">
          <p className="font-brand text-6xl font-extrabold tracking-tight sm:text-7xl">
            {shell.appName}
          </p>
          <p className="text-balance text-muted-foreground">{intro}</p>
        </div>
      ) : (
        <div className="flex items-center gap-2 font-brand text-xl font-bold">
          <Wallet className="size-5" aria-hidden />
          {shell.appName}
        </div>
      )}
      <Card className="w-full max-w-sm">
        <CardHeader>
          {eyebrow ? <p className="text-sm text-muted-foreground">{eyebrow}</p> : null}
          <CardTitle>
            <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="outline-none">
              {title}
            </h1>
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>{children}</CardContent>
        <CardFooter className="justify-center text-sm text-muted-foreground">{footer}</CardFooter>
      </Card>
    </main>
  )
}
