import { createFileRoute } from '@tanstack/react-router'
import { ComposePage } from '@/features/messages/compose-page'

export const Route = createFileRoute('/_app/messages/compose')({
  validateSearch: (search: Record<string, unknown>): { draftId?: string } => ({
    draftId:
      typeof search.draftId === 'string' && search.draftId.trim()
        ? search.draftId.trim()
        : undefined,
  }),
  component: ComposeRoute,
})

function ComposeRoute() {
  const { draftId } = Route.useSearch()
  return <ComposePage draftId={draftId} />
}
