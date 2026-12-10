import type { WorkflowDsl, WorkflowDslNode } from '@/api/process'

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
    }
  | {
      kind: 'condition'
      expr: string
      /** 条件边指向的分支名 */
      branchName?: string
      defaultEdge?: boolean
    }

/**
 * 从 DSL 展开审批路径预览：网关/包含网关的每条条件边都会插入条件标记。
 */
export function buildFlowPreviewItems(
  dsl?: WorkflowDsl | null
): FlowPreviewItem[] {
  if (!dsl?.nodes?.length) return []
  const byCode = new Map(dsl.nodes.map((node) => [node.code, node]))
  const start = dsl.nodes.find((node) => node.type === 'START') ?? dsl.nodes[0]
  const visited = new Set<string>()
  const result: FlowPreviewItem[] = []
  let current: WorkflowDslNode | undefined = start

  while (current && !visited.has(current.code)) {
    visited.add(current.code)
    result.push(nodePreviewItem(current))

    const outs = dsl.edges?.filter((edge) => edge.from === current!.code) ?? []
    const isGateway = current.type === 'GATEWAY' || current.type === 'INCLUSIVE'

    if (isGateway && outs.length > 0) {
      for (const edge of outs) {
        const target = byCode.get(edge.to)
        if (edge.conditionExpr?.trim()) {
          result.push({
            kind: 'condition',
            expr: edge.conditionExpr.trim(),
            branchName: target?.name || edge.to,
            defaultEdge: Boolean(edge.defaultEdge),
          })
        } else if (edge.defaultEdge) {
          result.push({
            kind: 'condition',
            expr: '默认边',
            branchName: target?.name || edge.to,
            defaultEdge: true,
          })
        }
      }
      // 线性主路径：优先默认边，否则首条出边
      const nextEdge = outs.find((edge) => edge.defaultEdge) ?? outs[0]
      current = nextEdge ? byCode.get(nextEdge.to) : undefined
      continue
    }

    const conditioned = outs.find((edge) => edge.conditionExpr?.trim())
    if (conditioned?.conditionExpr) {
      result.push({
        kind: 'condition',
        expr: conditioned.conditionExpr,
        branchName: byCode.get(conditioned.to)?.name,
      })
    }
    const nextEdge =
      outs.find((edge) => edge.defaultEdge) ?? conditioned ?? outs[0]
    current = nextEdge ? byCode.get(nextEdge.to) : undefined
  }

  for (const node of dsl.nodes) {
    if (visited.has(node.code)) continue
    result.push(nodePreviewItem(node))
  }
  return result
}

function nodePreviewItem(node: WorkflowDslNode): FlowPreviewItem {
  return {
    kind: 'node',
    code: node.code,
    name: node.name || node.code,
    type: node.type,
    approveMode: node.approveMode,
    assigneeType: node.assigneeType,
    assigneeRef: node.assigneeRef,
  }
}
