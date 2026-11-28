import { createFileRoute } from '@tanstack/react-router'
import { DictionariesPage } from '@/features/system/dictionaries-page'

export const Route = createFileRoute('/_app/system/dictionaries')({
  component: DictionariesPage,
})
