import { Plus, Wallet } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useAuth } from '@/features/auth/hooks/use-auth'

import { type Account, useAccounts, useUpdateAccount } from '../api'
import { AccountCard } from '../components/account-card'
import { AccountFormDialog } from '../components/account-form-dialog'
import { useMessages } from '@/i18n/language-context'

const LOADING_CARD_COUNT = 3
const GRID_CLASSES = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'

/** Which dialog is open: none, a new account, or editing one. */
type DialogState = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; account: Account }

export function AccountsPage() {
  const { user } = useAuth()
  const { common, accounts: text } = useMessages()
  const [showArchived, setShowArchived] = useState(false)
  const [dialog, setDialog] = useState<DialogState>({ mode: 'closed' })
  const accounts = useAccounts(showArchived)
  const updateAccount = useUpdateAccount()
  const switchId = useId()

  const openCreate = () => {
    setDialog({ mode: 'create' })
  }

  const toggleArchived = (account: Account) => {
    const isArchiving = !account.is_archived
    updateAccount.mutate(
      { id: account.id, body: { is_archived: isArchiving } },
      {
        onSuccess: () => {
          const message = isArchiving ? text.archivedToast : text.restoredToast
          toast.success(message(account.name), {
            action: {
              label: common.undo,
              onClick: () => {
                updateAccount.mutate({ id: account.id, body: { is_archived: !isArchiving } })
              },
            },
          })
        },
        onError: () => {
          toast.error((isArchiving ? text.archiveFailed : text.restoreFailed)(account.name))
        },
      },
    )
  }

  const editing = dialog.mode === 'edit' ? dialog.account : null

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{text.title}</h1>
          <p className="text-muted-foreground">{text.description}</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Switch id={switchId} checked={showArchived} onCheckedChange={setShowArchived} />
            <Label htmlFor={switchId}>{text.showArchived}</Label>
          </div>
          <Button onClick={openCreate}>
            <Plus aria-hidden />
            {text.newAccount}
          </Button>
        </div>
      </div>

      {accounts.isPending ? (
        <div className={GRID_CLASSES} aria-busy="true" aria-label={text.loading}>
          {Array.from({ length: LOADING_CARD_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-36 rounded-xl" />
          ))}
        </div>
      ) : accounts.isError ? (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button variant="outline" onClick={() => void accounts.refetch()}>
            {common.tryAgain}
          </Button>
        </div>
      ) : accounts.data.data.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Wallet aria-hidden />
            </EmptyMedia>
            <EmptyTitle>{showArchived ? text.emptyAll : text.emptyActive}</EmptyTitle>
            <EmptyDescription>{text.emptyDescription}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={openCreate}>
              <Plus aria-hidden />
              {text.addFirst}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className={GRID_CLASSES}>
          {accounts.data.data.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              onEdit={(selected) => {
                setDialog({ mode: 'edit', account: selected })
              }}
              onToggleArchived={toggleArchived}
            />
          ))}
        </div>
      )}

      {user && dialog.mode !== 'closed' ? (
        <AccountFormDialog
          // A fresh form per account (or for a new one), so values never leak between them.
          key={editing?.id ?? 'new'}
          open
          onOpenChange={(open) => {
            if (!open) setDialog({ mode: 'closed' })
          }}
          account={editing}
          defaultCurrency={user.default_currency}
        />
      ) : null}
    </div>
  )
}
