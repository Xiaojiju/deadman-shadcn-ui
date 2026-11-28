import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createHashHistory,
  createRouter,
} from '@tanstack/react-router'
import { routeTree } from '@/routeTree.gen'
import { Toaster } from 'sonner'
import { createQueryClient } from '@/api/query-client'
import { AppearanceProvider } from '@/components/providers/appearance-provider'
import { TooltipProvider } from '@/components/ui/tooltip'
import './i18n'
import './styles/index.css'

const queryClient = createQueryClient()
const router = createRouter({
  routeTree,
  history: createHashHistory(),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AppearanceProvider>
        <TooltipProvider delayDuration={200}>
          <RouterProvider router={router} />
          <Toaster position='top-right' richColors closeButton />
        </TooltipProvider>
      </AppearanceProvider>
    </QueryClientProvider>
  </StrictMode>
)
