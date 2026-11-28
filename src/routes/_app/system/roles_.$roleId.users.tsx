import { createFileRoute } from '@tanstack/react-router'
import { RoleUsersPage } from '@/features/system/role-users-page'

export const Route = createFileRoute('/_app/system/roles_/$roleId/users')({
  component: RoleUsersPage,
})
