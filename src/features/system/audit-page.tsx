import { useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useAuthority } from '@/api/authority'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { useAuditDrawer } from '@/components/providers/audit-drawer-context'

/**
 * 兼容旧路由 `/system/audit`：有权限时打开全局审计抽屉并回到概览。
 */
export function AuditPage() {
  const navigate = useNavigate()
  const { canOpen, isPending } = useAuthority()
  const { open } = useAuditDrawer()
  const allowed = canOpen('/system/audit')

  useEffect(() => {
    if (isPending || !allowed) return
    open()
    void navigate({ to: '/overview', replace: true })
  }, [allowed, isPending, navigate, open])

  if (isPending) return <PageStatus loading />
  if (!allowed) return <Forbidden />
  return <PageStatus loading />
}
