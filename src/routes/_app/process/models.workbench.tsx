import { createFileRoute } from '@tanstack/react-router'
import { ProcessModelsPage } from '@/features/process/models-page'

type WorkbenchSearch = {
  /** 要打开的流程定义 ID；缺省表示新建。 */
  definitionId?: string
  /** view 只读查看，edit 进入编辑。 */
  mode?: 'view' | 'edit'
}

function readText(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export const Route = createFileRoute('/_app/process/models/workbench')({
  validateSearch: (search: Record<string, unknown>): WorkbenchSearch => ({
    definitionId: readText(search.definitionId),
    mode:
      search.mode === 'view' || search.mode === 'edit'
        ? search.mode
        : undefined,
  }),
  component: WorkbenchRoute,
})

/** 编排工作台：把路由 search 注入画布（详情只读 / 编辑读写）。 */
function WorkbenchRoute() {
  const { definitionId, mode } = Route.useSearch()
  return (
    <ProcessModelsPage
      key={[definitionId ?? 'new', mode ?? 'edit'].join(':')}
      initialDefinitionId={definitionId}
      mode={mode ?? 'edit'}
    />
  )
}
