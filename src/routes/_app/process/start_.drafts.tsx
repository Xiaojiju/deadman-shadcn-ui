import { createFileRoute } from '@tanstack/react-router'
import { ProcessStartDraftsPage } from '@/features/process/start-drafts-page'

export const Route = createFileRoute('/_app/process/start_/drafts')({
  component: ProcessStartDraftsPage,
})
