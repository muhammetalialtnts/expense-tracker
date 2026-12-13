import { LogOut, Settings } from 'lucide-react'
import { Link } from 'react-router'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useLogout } from '@/features/auth/hooks/use-logout'
import { useMessages } from '@/i18n/language-context'

const MAX_INITIALS = 2

/** "Ada Lovelace" → "AL"; falls back to the first letter of the email. */
function getInitials(name: string, email: string): string {
  const initials = name
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .slice(0, MAX_INITIALS)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
  return initials || email.charAt(0).toUpperCase()
}

/** Header menu for the signed-in user: who they are, settings and logging out. */
export function UserMenu() {
  const { user } = useAuth()
  const { logout, isPending } = useLogout()
  const { userMenu } = useMessages().shell
  if (!user) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label={userMenu.label}>
          <Avatar className="size-8">
            <AvatarFallback aria-hidden>{getInitials(user.name, user.email)}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate font-medium text-foreground">{user.name}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/settings">
            <Settings aria-hidden />
            {userMenu.settings}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isPending} onSelect={() => void logout()}>
          <LogOut aria-hidden />
          {userMenu.logOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
