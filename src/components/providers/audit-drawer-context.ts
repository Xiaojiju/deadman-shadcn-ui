import { createContext, useContext } from 'react'

/** 全局「操作与审计日志」抽屉开关。 */
export type AuditDrawerApi = {
  open: () => void
  close: () => void
}

const AuditDrawerContext = createContext<AuditDrawerApi | null>(null)

export function useAuditDrawer() {
  const value = useContext(AuditDrawerContext)
  if (!value) {
    throw new Error('useAuditDrawer 必须在 AuditDrawerProvider 内使用')
  }
  return value
}

export { AuditDrawerContext }
