import { Outlet } from '@tanstack/react-router'
import { SettingsLayout } from '@/components/layout/settings-layout'

export function SettingsLayoutRoute() {
  return (
    <SettingsLayout>
      <Outlet />
    </SettingsLayout>
  )
}
