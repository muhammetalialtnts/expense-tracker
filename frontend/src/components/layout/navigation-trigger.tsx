import { useEffect, useRef } from 'react'

import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { useMessages } from '@/i18n/language-context'

/**
 * Header button that collapses the sidebar on desktop and opens it as a sheet on phones.
 *
 * The sheet is opened from outside Radix's own `Dialog.Trigger`, so Radix has nothing to give focus
 * back to when it closes and focus would fall to `<body>`. This puts it back on the button.
 */
export function NavigationTrigger() {
  const { isMobile, openMobile } = useSidebar()
  const { shell } = useMessages()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(openMobile)

  useEffect(() => {
    if (isMobile && wasOpen.current && !openMobile) buttonRef.current?.focus()
    wasOpen.current = openMobile
  }, [isMobile, openMobile])

  return <SidebarTrigger ref={buttonRef} className="-ml-1" aria-label={shell.toggleNavigation} />
}
