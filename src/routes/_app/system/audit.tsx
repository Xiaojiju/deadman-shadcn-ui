import { createFileRoute } from '@tanstack/react-router'
import { AuditPage } from '@/features/system/audit-page'

export const Route = createFileRoute('/_app/system/audit')({
  component: AuditPage,
})
