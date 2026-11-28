import { createFileRoute } from '@tanstack/react-router'
import { SentPage } from '@/features/messages/sent-page'

export const Route = createFileRoute('/_app/messages/sent')({
  component: SentPage,
})
