import { createFileRoute } from '@tanstack/react-router'
import { KnowledgePreviewPage } from '@/features/knowledge/preview-page'

export const Route = createFileRoute('/_app/knowledge/preview')({
  component: KnowledgePreviewPage,
})
