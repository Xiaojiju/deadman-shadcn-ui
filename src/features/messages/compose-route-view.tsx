import { getRouteApi } from '@tanstack/react-router'
import { ComposePage } from '@/features/messages/compose-page'

const routeApi = getRouteApi('/_app/messages/compose')

export function ComposeRoute() {
  const { draftId } = routeApi.useSearch()
  return (
    <ComposePage
      key={draftId === undefined ? 'new' : `draft:${draftId}`}
      draftId={draftId}
    />
  )
}
