import type { Department, User } from '@/types/system'
import type {
  WorkflowDsl,
  WorkflowDslEdge,
  WorkflowDslNode,
} from '@/api/process'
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
      /** 运行时预览解析出的审批人用户 ID */
      resolvedUserIds?: string[]
      /** 无审批人时默认跳过（如部门主管未配置） */
      skipped?: boolean
      skipReason?: string
      /** 互斥/包含网关未命中分支上的节点，仍展示但不计入当前路由 */
      inactive?: boolean
      /** 网关分支内的子节点，预览时用分支样式而不是主轴圆点 */
      branch?: boolean
      /** 所属网关分支序号，从 0 开始 */
      branchIndex?: number
      /** 节点 SLA 小时数，发起预览用于估算耗时 */
      slaHours?: number | null
    }
  | {
      kind: 'condition'
      expr: string
      /** 条件边指向的分支名 */
      branchName?: string
      defaultEdge?: boolean
      /** 当前表单下是否命中该分支 */
      matched?: boolean
      /** 网关分支条件，预览时用分支样式而不是主轴圆点 */
      branch?: boolean
      /** 所属网关分支序号，从 0 开始 */
      branchIndex?: number
    }

export type FlowPreviewResolveOptions = {
  formValues?: Record<string, unknown>
  departments?: Department[]
  users?: User[]
  /** 发起部门 ID（来自系统组件或主部门） */
  starterDepartmentId?: string | null
}

/**
 * 从 DSL 展开审批路径预览：网关各分支就地展开，未命中节点不再追加到结束之后。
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
  const formValues = options.formValues ?? {}

  const outsOf = (code: string) =>
    dsl.edges?.filter((edge) => edge.from === code) ?? []

  const expandFrom = (
    code: string | undefined,
    stopAt: string | undefined,
    inactive: boolean,
    branchIndex?: number
  ) => {
    let current = code ? byCode.get(code) : undefined
    const inBranch = branchIndex != null
    while (current && current.code !== stopAt && !visited.has(current.code)) {
      visited.add(current.code)
      result.push(
        nodePreviewItem(current, options, inactive, inBranch, branchIndex)
      )

      if (isSplitNode(current.type)) {
        current = expandSplit(current, inactive, branchIndex)
        continue
      }

      const outs = outsOf(current.code)
      const conditioned = outs.find((edge) => edge.conditionExpr?.trim())
      if (conditioned?.conditionExpr) {
        const matched = evaluateFormCondition(
          conditioned.conditionExpr,
          formValues
        )
        result.push({
          kind: 'condition',
          expr: conditioned.conditionExpr,
          branchName: byCode.get(conditioned.to)?.name,
          matched: matched === true,
          branch: inBranch || undefined,
          branchIndex,
        })
      }
      const nextEdge =
        outs.find((edge) => edge.defaultEdge) ?? conditioned ?? outs[0]
      current = nextEdge ? byCode.get(nextEdge.to) : undefined
    }
  }

  const expandSplit = (
    node: WorkflowDslNode,
    inactive: boolean,
    parentBranchIndex?: number
  ) => {
    const outs = outsOf(node.code)
    const merge = findMergeCode(
      outs.map((edge) => edge.to),
      outsOf
    )
    const selected = new Set(
      selectSplitEdges(outs, formValues, node.type).map((edge) => edge.to)
    )
    outs.forEach((edge, index) => {
      const branchIndex = parentBranchIndex ?? index
      const target = byCode.get(edge.to)
      const matched = selected.has(edge.to)
      if (edge.conditionExpr?.trim()) {
        result.push({
          kind: 'condition',
          expr: edge.conditionExpr.trim(),
          branchName: target?.name || edge.to,
          defaultEdge: Boolean(edge.defaultEdge),
          matched,
          branch: true,
          branchIndex,
        })
      } else if (edge.defaultEdge) {
        result.push({
          kind: 'condition',
          expr: '默认边',
          branchName: target?.name || edge.to,
          defaultEdge: true,
          matched,
          branch: true,
          branchIndex,
        })
      }
      expandFrom(edge.to, merge, inactive || !matched, branchIndex)
    })
    return merge ? byCode.get(merge) : undefined
  }

  expandFrom(start.code, undefined, false)

  for (const node of dsl.nodes) {
    if (visited.has(node.code)) continue
    result.push(nodePreviewItem(node, options, true))
  }
  return result
}

function isSplitNode(type: string) {
  return type === 'GATEWAY' || type === 'INCLUSIVE' || type === 'PARALLEL'
}

/** 按网关类型选出当前表单会走的出边。 */
function selectSplitEdges(
  outs: WorkflowDslEdge[],
  formValues: Record<string, unknown>,
  type: string
): WorkflowDslEdge[] {
  if (type === 'PARALLEL') return outs
  const conditioned = outs.filter(
    (edge) => edge.conditionExpr?.trim() && !edge.defaultEdge
  )
  const hits = conditioned.filter(
    (edge) => evaluateFormCondition(edge.conditionExpr, formValues) === true
  )
  if (type === 'INCLUSIVE' && hits.length > 0) return hits
  if (hits.length > 0) return [hits[0]]
  const fallback = outs.find((edge) => edge.defaultEdge) ?? outs[0]
  return fallback ? [fallback] : []
}

/**
 * 找出各分支重新汇合的节点；没有公共后继时返回 undefined。
 */
function findMergeCode(
  starts: string[],
  outsOf: (code: string) => WorkflowDslEdge[]
): string | undefined {
  if (starts.length === 0) return undefined
  if (starts.length === 1) return undefined
  const reachable = starts.map((start) => reachableCodes(start, outsOf))
  const [first, ...rest] = reachable
  const common = [...first].filter((code) => rest.every((set) => set.has(code)))
  if (common.length === 0) return undefined
  for (const code of first) {
    if (common.includes(code)) return code
  }
  return common[0]
}

function reachableCodes(
  start: string,
  outsOf: (code: string) => WorkflowDslEdge[]
) {
  const seen = new Set<string>()
  const queue = [start]
  while (queue.length > 0) {
    const code = queue.shift()
    if (!code || seen.has(code)) continue
    seen.add(code)
    for (const edge of outsOf(code)) queue.push(edge.to)
  }
  return seen
}

function nodePreviewItem(
  node: WorkflowDslNode,
  options: FlowPreviewResolveOptions,
  inactive = false,
  branch = false,
  branchIndex?: number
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
    slaHours: node.slaHours,
    inactive: inactive || undefined,
    branch: branch || undefined,
    branchIndex: branch ? branchIndex : undefined,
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
function resolveDeptManagerId(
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
