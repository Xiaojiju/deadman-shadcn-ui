import { createFileRoute } from '@tanstack/react-router'
import { DepartmentsPage } from '@/features/system/departments-page'

export const Route = createFileRoute('/_app/system/departments')({
  component: DepartmentsPage,
})
