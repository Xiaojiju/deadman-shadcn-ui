import { createFileRoute } from '@tanstack/react-router'
import { ComposeRoute } from '@/features/messages/compose-route-view'

export const Route = createFileRoute('/_app/messages/compose')({
  validateSearch: (search: Record<string, unknown>): { draftId?: string } => ({
    draftId:
      typeof search.draftId === 'string' && search.draftId.trim()
        ? search.draftId.trim()
        : undefined,
  }),
  component: ComposeRoute,
})
