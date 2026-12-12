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
}

/** Centered card shared by the sign-in and sign-up pages, shown outside the app layout. */
export function AuthCard({
  title,
  description,
  children,
  footer,
  eyebrow,
  titleRef,
}: AuthCardProps) {
  const { shell } = useMessages()
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      <div className="flex items-center gap-2 font-semibold">
        <Wallet className="size-5" aria-hidden />
        {shell.appName}
      </div>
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
