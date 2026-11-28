import { createFileRoute } from '@tanstack/react-router'
import { ProcessModelsPage } from '@/features/process/models-page'

export const Route = createFileRoute('/_app/process/models')({
  component: ProcessModelsPage,
})
