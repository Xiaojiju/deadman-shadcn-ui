import { createFileRoute } from '@tanstack/react-router'
import { ComponentsPage } from '@/features/components/components-page'

export const Route = createFileRoute('/_app/system/components')({
  component: ComponentsPage,
})
