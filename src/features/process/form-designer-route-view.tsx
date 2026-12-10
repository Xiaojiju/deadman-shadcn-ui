import { getRouteApi } from '@tanstack/react-router'
import { ProcessFormDesignerPage } from '@/features/process/form-designer-page'

const routeApi = getRouteApi('/_app/process/models/form')

export function FormRoute() {
  const { definitionId } = routeApi.useSearch()
  return <ProcessFormDesignerPage key={definitionId ?? 'none'} />
}
