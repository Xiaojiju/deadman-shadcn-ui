import { createFileRoute } from '@tanstack/react-router'
import { WorkbenchRoute } from '@/features/process/models-workbench-route-view'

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
