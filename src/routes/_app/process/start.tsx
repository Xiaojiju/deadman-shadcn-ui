import { createFileRoute } from '@tanstack/react-router'
import { ProcessStartPage } from '@/features/process/start-page'

export const Route = createFileRoute('/_app/process/start')({
  component: ProcessStartPage,
})
