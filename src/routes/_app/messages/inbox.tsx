import { createFileRoute } from '@tanstack/react-router'
import { InboxPage } from '@/features/messages/inbox-page'

export const Route = createFileRoute('/_app/messages/inbox')({
  component: InboxPage,
})
