import { createFileRoute } from '@tanstack/react-router'
import { ProcessArchivedPage } from '@/features/process/archived-page'

export const Route = createFileRoute('/_app/process/archived')({
  component: ProcessArchivedPage,
})
