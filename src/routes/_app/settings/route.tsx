import { createFileRoute } from '@tanstack/react-router'
import { SettingsLayoutRoute } from '@/components/layout/settings-route-view'

export const Route = createFileRoute('/_app/settings')({
  component: SettingsLayoutRoute,
})
