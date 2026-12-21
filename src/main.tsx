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
import { appQueryClient } from '@/api/query-client'
import { AppearanceProvider } from '@/components/providers/appearance-provider'
import { TooltipProvider } from '@/components/ui/tooltip'
import './i18n'
import './styles/index.css'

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
    <QueryClientProvider client={appQueryClient}>
      <AppearanceProvider>
        <TooltipProvider delayDuration={200}>
          <RouterProvider router={router} />
          <Toaster position='top-right' richColors closeButton />
        </TooltipProvider>
      </AppearanceProvider>
    </QueryClientProvider>
  </StrictMode>
)

/** HTML 内联启动层：等首帧画完再淡出，避免刷新白屏。 */
function dismissBootSplash() {
  const splash = document.getElementById('boot-splash')
  if (!splash || splash.dataset.leaving === '1') return
  splash.dataset.leaving = '1'
  splash.classList.add('is-leaving')
  window.setTimeout(() => splash.remove(), 320)
}

requestAnimationFrame(() => {
  requestAnimationFrame(dismissBootSplash)
})
