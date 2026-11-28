import { createFileRoute } from '@tanstack/react-router'
import { PermissionsPage } from '@/features/system/permissions-page'

export const Route = createFileRoute('/_app/system/permissions')({
  component: PermissionsPage,
})
