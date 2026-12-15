import type { Department, User } from '@/types/system'
import type { WorkflowDsl, WorkflowDslEdge, WorkflowDslNode } from '@/api/process'
import { evaluateFormCondition } from '@/features/process/condition-expression'

export type FlowPreviewItem =
  | {
      kind: 'node'
      code: string
      name: string
      type: string
      approveMode?: string | null
      assigneeType?: string | null
      assigneeRef?: string | null
      /** @deprecated 兼容旧调用；优先用 assigneeType + assigneeRef */
      assigneeHint?: string
      /** 运行时预览解析出的审批人用户 ID */
      resolvedUserIds?: string[]
      /** 无审批人时默认跳过（如部门主管未配置） */
      skipped?: boolean
      skipReason?: string
    }
  | {
      kind: 'condition'
      expr: string
      /** 条件边指向的分支名 */
      branchName?: string
      defaultEdge?: boolean
      /** 当前表单下是否命中该分支 */
      matched?: boolean
    }

export type FlowPreviewResolveOptions = {
  formValues?: Record<string, unknown>
  departments?: Department[]
  users?: User[]
  /** 发起部门 ID（来自系统组件或主部门） */
  starterDepartmentId?: string | null
}

/**
 * 从 DSL 展开审批路径预览：可按表单值选边，并解析部门主管等审批人。
 */
export function buildFlowPreviewItems(
  dsl?: WorkflowDsl | null,
  options: FlowPreviewResolveOptions = {}
): FlowPreviewItem[] {
  if (!dsl?.nodes?.length) return []
  const byCode = new Map(dsl.nodes.map((node) => [node.code, node]))
  const start = dsl.nodes.find((node) => node.type === 'START') ?? dsl.nodes[0]
  const visited = new Set<string>()
  const result: FlowPreviewItem[] = []
  let current: WorkflowDslNode | undefined = start
  const formValues = options.formValues ?? {}

  while (current && !visited.has(current.code)) {
    visited.add(current.code)
    result.push(nodePreviewItem(current, options))

    const outs = dsl.edges?.filter((edge) => edge.from === current!.code) ?? []
    const isGateway = current.type === 'GATEWAY' || current.type === 'INCLUSIVE'

    if (isGateway && outs.length > 0) {
      const picked = pickGatewayEdge(outs, formValues, current.type === 'INCLUSIVE')
      for (const edge of outs) {
        const target = byCode.get(edge.to)
        if (edge.conditionExpr?.trim()) {
          result.push({
            kind: 'condition',
            expr: edge.conditionExpr.trim(),
            branchName: target?.name || edge.to,
            defaultEdge: Boolean(edge.defaultEdge),
            matched: picked?.to === edge.to,
          })
        } else if (edge.defaultEdge) {
          result.push({
            kind: 'condition',
            expr: '默认边',
            branchName: target?.name || edge.to,
            defaultEdge: true,
            matched: picked?.to === edge.to,
          })
        }
      }
      current = picked ? byCode.get(picked.to) : undefined
      continue
    }

    const conditioned = outs.find((edge) => edge.conditionExpr?.trim())
    if (conditioned?.conditionExpr) {
      const matched = evaluateFormCondition(conditioned.conditionExpr, formValues)
      result.push({
        kind: 'condition',
        expr: conditioned.conditionExpr,
        branchName: byCode.get(conditioned.to)?.name,
        matched: matched === true,
      })
    }
    const nextEdge =
      outs.find((edge) => edge.defaultEdge) ?? conditioned ?? outs[0]
    current = nextEdge ? byCode.get(nextEdge.to) : undefined
  }

  for (const node of dsl.nodes) {
    if (visited.has(node.code)) continue
    result.push(nodePreviewItem(node, options))
  }
  return result
}

function pickGatewayEdge(
  outs: WorkflowDslEdge[],
  formValues: Record<string, unknown>,
  inclusive: boolean
): WorkflowDslEdge | undefined {
  const conditioned = outs.filter(
    (edge) => edge.conditionExpr?.trim() && !edge.defaultEdge
  )
  const hits = conditioned.filter(
    (edge) => evaluateFormCondition(edge.conditionExpr, formValues) === true
  )
  if (inclusive && hits.length > 0) {
    // 预览线性展示：取首条命中边作为主路径
    return hits[0]
  }
  if (hits.length > 0) return hits[0]
  return outs.find((edge) => edge.defaultEdge) ?? outs[0]
}

function nodePreviewItem(
  node: WorkflowDslNode,
  options: FlowPreviewResolveOptions
): FlowPreviewItem {
  const assigneeType = (node.assigneeType || '').toUpperCase()
  const base: Extract<FlowPreviewItem, { kind: 'node' }> = {
    kind: 'node',
    code: node.code,
    name: node.name || node.code,
    type: node.type,
    approveMode: node.approveMode,
    assigneeType: node.assigneeType,
    assigneeRef: node.assigneeRef,
  }

  if (assigneeType === 'MANAGER' || node.assigneeRef?.trim() === 'STARTER') {
    const managerId = resolveDeptManagerId(
      options.starterDepartmentId,
      options.departments ?? []
    )
    if (managerId) {
      return { ...base, resolvedUserIds: [managerId], skipped: false }
    }
    return {
      ...base,
      resolvedUserIds: [],
      skipped: true,
      skipReason: '无部门主管，将自动跳过',
    }
  }

  if (assigneeType === 'USER' && node.assigneeRef?.trim()) {
    const ids = node.assigneeRef
      .split(/[,，\s]+/)
      .map((part) => part.trim())
      .filter(Boolean)
    return { ...base, resolvedUserIds: ids }
  }

  return base
}

/**
 * 从发起部门沿上级查找第一个配置了主管的部门。
 */
export function resolveDeptManagerId(
  starterDepartmentId: string | null | undefined,
  departments: Department[]
): string | undefined {
  if (!starterDepartmentId) return undefined
  const byId = new Map(departments.map((item) => [item.id, item]))
  let cursor = byId.get(starterDepartmentId)
  const visited = new Set<string>()
  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id)
    const managerId = cursor.managerUserId || cursor.manager?.id
    if (managerId) return String(managerId)
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined
  }
  return undefined
}
