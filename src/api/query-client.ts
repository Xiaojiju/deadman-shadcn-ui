import { QueryClient } from '@tanstack/react-query'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: true,
      },
    },
  })
}

/** 应用级单例：登录/登出时清空，避免沿用上一账号的权限与资料缓存。 */
export const appQueryClient = createQueryClient()

/** 切换账号时丢弃全部查询缓存（侧栏权限、资料、业务列表等）。 */
export function clearAccountQueries() {
  appQueryClient.clear()
}
