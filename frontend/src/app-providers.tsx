import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { ThemeProvider } from '@/components/theme/theme-provider'
import { useTheme } from '@/components/theme/theme-context'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

interface AppProvidersProps {
  queryClient: QueryClient
  children: ReactNode
}

/** Toasts follow the app's theme choice, not only the system one. */
function ThemedToaster() {
  const { resolvedTheme } = useTheme()
  return <Toaster richColors theme={resolvedTheme} />
}

/** App-wide providers (theme, queries, tooltips, toasts), shared by the real app and component tests. */
export function AppProviders({ queryClient, children }: AppProvidersProps) {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          {children}
          <ThemedToaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
