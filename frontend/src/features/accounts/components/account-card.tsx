import { Archive, ArchiveRestore, EllipsisVertical, Pencil } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

import { ACCOUNT_TYPE_INFO } from '../account-types'
import type { Account } from '../api'

interface AccountCardProps {
  account: Account
  onEdit: (account: Account) => void
  onToggleArchived: (account: Account) => void
}

export function AccountCard({ account, onEdit, onToggleArchived }: AccountCardProps) {
  const { label, icon: TypeIcon } = ACCOUNT_TYPE_INFO[account.type]
  const isNegative = account.current_balance_minor < 0

  return (
    <Card
      className={cn(account.is_archived && 'opacity-70')}
      aria-label={account.name}
      role="group"
    >
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TypeIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{account.name}</span>
        </CardTitle>
        <CardDescription className="flex items-center gap-2">
          {label} · {account.currency}
          {account.is_archived ? <Badge variant="secondary">Archived</Badge> : null}
        </CardDescription>
        <CardAction>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Actions for ${account.name}`}>
                <EllipsisVertical aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => {
                  onEdit(account)
                }}
              >
                <Pencil aria-hidden />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  onToggleArchived(account)
                }}
              >
                {account.is_archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
                {account.is_archived ? 'Unarchive' : 'Archive'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardAction>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">Current balance</p>
        <p className={cn('text-2xl font-semibold tabular-nums', isNegative && 'text-destructive')}>
          {formatMoney(account.current_balance_minor, account.currency)}
        </p>
      </CardContent>
    </Card>
  )
}
