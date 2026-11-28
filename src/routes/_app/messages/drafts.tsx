import { createFileRoute } from '@tanstack/react-router'
import { DraftsPage } from '@/features/messages/drafts-page'

export const Route = createFileRoute('/_app/messages/drafts')({
  component: DraftsPage,
})
