import { Outlet, createFileRoute } from '@tanstack/react-router'
import { SettingsLayout } from '@/components/layout/settings-layout'

export const Route = createFileRoute('/_app/settings')({
  component: SettingsLayoutRoute,
})

function SettingsLayoutRoute() {
  return (
    <SettingsLayout>
      <Outlet />
    </SettingsLayout>
  )
}
