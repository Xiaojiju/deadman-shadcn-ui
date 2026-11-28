import { createFileRoute, redirect } from '@tanstack/react-router'
import { readSession } from '@/api/auth'
import { AppShell } from '@/components/layout/app-shell'

export const Route = createFileRoute('/_app')({
  beforeLoad: ({ location }) => {
    if (!readSession()) {
      throw redirect({
        to: '/login',
        search: { next: location.pathname },
      })
    }
  },
  component: AppShell,
})
