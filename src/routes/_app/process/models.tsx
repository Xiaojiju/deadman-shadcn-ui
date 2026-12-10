import { createFileRoute } from '@tanstack/react-router'
import { ProcessModelsRoute } from '@/features/process/models-route-view'

export const Route = createFileRoute('/_app/process/models')({
  component: ProcessModelsRoute,
})
