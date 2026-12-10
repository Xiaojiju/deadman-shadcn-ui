import { getRouteApi } from '@tanstack/react-router'
import { ProcessModelsPage } from '@/features/process/models-page'

const routeApi = getRouteApi('/_app/process/models/workbench')

/** 编排工作台：把路由 search 注入画布（详情只读 / 编辑读写）。 */
export function WorkbenchRoute() {
  const { definitionId, mode } = routeApi.useSearch()
  return (
    <ProcessModelsPage
      key={[definitionId ?? 'new', mode ?? 'edit'].join(':')}
      initialDefinitionId={definitionId}
      mode={mode ?? 'edit'}
    />
  )
}
