import { Outlet, createFileRoute, useRouterState } from '@tanstack/react-router'
import { DefinitionsPage } from '@/features/process/definitions-page'

export const Route = createFileRoute('/_app/process/models')({
  component: ProcessModelsRoute,
})

/**
 * `/process/models` 渲染定义列表。
 * 工作台与表单是子路由，父组件只留 Outlet，避免列表套在画布外面。
 */
function ProcessModelsRoute() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const nested =
    pathname.startsWith('/process/models/workbench') ||
    pathname.startsWith('/process/models/form')
  if (nested) return <Outlet />
  return <DefinitionsPage />
}
