import type { RouteObject } from 'react-router'

import { AppLayout } from '@/components/layout/app-layout'
import { navItems } from '@/config/navigation'
import { NotFoundPage } from '@/pages/not-found-page'
import { PlaceholderPage } from '@/pages/placeholder-page'

// Each feature task swaps its placeholder for the real page here.
const pageRoutes: RouteObject[] = navItems.map((item) => {
  const element = (
    <PlaceholderPage title={item.title} description={item.description} plannedIn={item.plannedIn} />
  )
  return item.path === '/' ? { index: true, element } : { path: item.path, element }
})

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    children: [...pageRoutes, { path: '*', element: <NotFoundPage /> }],
  },
]
