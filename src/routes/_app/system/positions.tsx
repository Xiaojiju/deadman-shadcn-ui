import { createFileRoute } from '@tanstack/react-router'
import { PositionsPage } from '@/features/system/positions-page'

export const Route = createFileRoute('/_app/system/positions')({
  component: PositionsPage,
})
