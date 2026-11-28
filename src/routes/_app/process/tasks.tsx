import { createFileRoute } from '@tanstack/react-router'
import { ProcessTasksPage } from '@/features/process/tasks-page'

export const Route = createFileRoute('/_app/process/tasks')({
  component: ProcessTasksPage,
})
