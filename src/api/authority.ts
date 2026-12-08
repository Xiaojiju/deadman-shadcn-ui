import { useQuery } from '@tanstack/react-query'
import { readSession } from '@/api/auth'
import { request } from '@/api/http'

interface CurrentAuthority {
  permissionCodes: string[]
  superAdmin: boolean
}

const routePermissions: Readonly<Record<string, readonly string[]>> = {
  '/system/users': ['user:list:read'],
  '/system/roles': ['role:list:read'],
  '/system/departments': ['dept:list:read'],
  '/system/positions': ['position:list:read'],
  '/files': ['file:read'],
  '/messages/inbox': ['notification:inbox:read'],
  '/messages/sent': ['notification:inbox:read'],
  '/messages/compose': ['notification:inbox:read', 'notification:send'],
  '/settings/account': ['user:profile:read'],
  '/settings/password': ['auth:password:change'],
}

export function useAuthority() {
  const backend = Boolean(readSession())
  const query = useQuery({
    queryKey: ['account', 'authority'],
    queryFn: () => request<CurrentAuthority>('/api/auth/permissions'),
    enabled: backend,
    staleTime: 30_000,
    retry: false,
  })
  const can = (permission: string) =>
    !backend ||
    query.data?.superAdmin === true ||
    query.data?.permissionCodes.includes(permission) === true
  return {
    can,
    canOpen: (route: string) =>
      !Object.prototype.hasOwnProperty.call(routePermissions, route) ||
      routePermissions[route].every(can),
    isPending: backend && query.isPending,
    error: backend ? query.error : null,
    superAdmin: query.data?.superAdmin === true,
  }
}
