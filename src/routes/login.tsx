import { createFileRoute, redirect } from '@tanstack/react-router'
import { readSession } from '@/api/auth'
import { LoginPage } from '@/features/public/login-page'

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { next?: string } => ({
    next: typeof search.next === 'string' ? search.next : undefined,
  }),
  beforeLoad: () => {
    if (readSession()) {
      throw redirect({ to: '/overview' })
    }
  },
  component: LoginPage,
})
