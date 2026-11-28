import { createFileRoute } from '@tanstack/react-router'
import { KnowledgeEditorPage } from '@/features/knowledge/editor-page'

export const Route = createFileRoute('/_app/knowledge/editor')({
  component: KnowledgeEditorPage,
})
