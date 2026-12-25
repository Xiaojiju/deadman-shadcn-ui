import { useQuery } from '@tanstack/react-query'
import { readSession } from '@/api/auth'
import { request } from '@/api/http'

interface CurrentAuthority {
  permissionCodes: string[]
  superAdmin: boolean
}

/** 路由入口所需权限码；未登记的路径视为公开（仅需登录）。 */
const routePermissions: Readonly<Record<string, readonly string[]>> = {
  '/system/users': ['user:list:read'],
  '/system/roles': ['role:list:read'],
  '/system/permissions': ['role:list:read'],
  '/system/departments': ['dept:list:read'],
  '/system/positions': ['position:list:read'],
  '/system/dictionaries': ['dict:list:read'],
  '/system/audit': ['audit:list:read'],
  '/files': ['file:read'],
  /** 发起页需拉已发布定义列表，故同时要求 start + definition:read */
  '/process/start': ['process:instance:start', 'process:definition:read'],
  '/process/start/drafts': ['process:instance:start', 'process:definition:read'],
  '/process/tasks': ['process:task:handle'],
  '/process/archived': ['process:archive:read'],
  '/process/models': ['process:definition:read'],
  '/process/models/workbench': ['process:definition:read'],
  '/process/models/form': ['process:definition:read'],
  '/messages/inbox': ['notification:inbox:read'],
  '/messages/sent': ['notification:sent:read'],
  '/messages/compose': ['notification:send'],
  '/messages/drafts': ['notification:send'],
  '/settings/account': ['user:profile:read'],
  '/settings/password': ['auth:password:change'],
}

/** 用会话片段区分账号缓存，切换登录后不会命中上一用户的权限结果。 */
function authorityCacheScope() {
  const session = readSession()
  if (!session) return 'anon'
  return `${session.expiresAt}:${session.accessToken.slice(-16)}`
}

export function useAuthority() {
  const session = readSession()
  const backend = Boolean(session)
  const query = useQuery({
    queryKey: ['account', 'authority', authorityCacheScope()],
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
    /** 权限尚未拉到时不要按空集过滤侧栏，避免切号瞬间菜单被滤空 */
    isPending: backend && query.isPending,
    isReady: !backend || query.isSuccess,
    error: backend ? query.error : null,
    refetch: query.refetch,
    superAdmin: query.data?.superAdmin === true,
  }
}
