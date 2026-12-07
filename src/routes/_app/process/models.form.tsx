import { createFileRoute } from '@tanstack/react-router'
import { ProcessFormDesignerPage } from '@/features/process/form-designer-page'

type FormSearch = {
  /** 要编排表单的流程定义 ID。 */
  definitionId?: string
  /** 新建流程向导。为 new 时表单页可跳过，直接进入流程编排。 */
  wizard?: 'new'
}

export const Route = createFileRoute('/_app/process/models/form')({
  validateSearch: (search: Record<string, unknown>): FormSearch => ({
    definitionId:
      typeof search.definitionId === 'string' && search.definitionId.trim()
        ? search.definitionId.trim()
        : undefined,
    wizard: search.wizard === 'new' ? 'new' : undefined,
  }),
  component: FormRoute,
})

function FormRoute() {
  const { definitionId } = Route.useSearch()
  return <ProcessFormDesignerPage key={definitionId ?? 'none'} />
}
