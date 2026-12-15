import type {
  WorkflowDsl,
  WorkflowDslEdge,
  WorkflowDslNode,
} from '@/api/process'

/** 画布阶段：审批、互斥网关、并行任务组或服务回调。 */
export type LinearStage = {
  id: string
  title: string
  nodeCode: string
  nodeName: string
  body: string
  kind?: 'approve' | 'gateway' | 'parallel' | 'inclusive' | 'service' | 'cc'
  assigneeType: 'USER' | 'ROLE' | 'MANAGER'
  assigneeRef: string
  slaHours?: number
  /** SINGLE 单签 / ALL 会签 / ANY 或签 */
  approveMode?: 'SINGLE' | 'ALL' | 'ANY'
  /** 网关/并行出边分支 */
  branches?: GatewayBranch[]
  /** SERVICE Webhook 地址 */
  webhookUrl?: string
  /** SERVICE 超时毫秒 */
  webhookTimeoutMs?: number
}

export type GatewayBranch = {
  nodeCode: string
  nodeName: string
  /** 分支审批人类型，默认 USER */
  assigneeType?: 'USER' | 'ROLE'
  assigneeRef: string
  conditionExpr?: string
  defaultEdge?: boolean
}

const URGENCY_MAP: Record<string, string> = {
  常规: 'NORMAL',
  重要关注: 'IMPORTANT',
  紧急阻断: 'URGENT',
  NORMAL: 'NORMAL',
  IMPORTANT: 'IMPORTANT',
  URGENT: 'URGENT',
}

/**
 * 将画布阶段转为后端 WorkflowDsl。
 * 支持串行审批、SERVICE、至多一个 GATEWAY / INCLUSIVE / PARALLEL+JOIN，可顺序组合。
 */
export function stagesToDsl(input: {
  title: string
  category?: string
  urgency?: string
  defKey?: string
  /** ALL / DEPT / POSITION / USER */
  startScopeType?: string
  /** 部门、岗位或用户 ID，逗号分隔 */
  startScopeRefs?: string
  stages: LinearStage[]
}): WorkflowDsl {
  const stages = input.stages
  const gatewayCount = stages.filter((s) => s.kind === 'gateway').length
  const parallelCount = stages.filter((s) => s.kind === 'parallel').length
  const inclusiveCount = stages.filter((s) => s.kind === 'inclusive').length
  if (gatewayCount > 1) {
    throw new Error('当前版本至多支持一个互斥网关')
  }
  if (parallelCount > 1) {
    throw new Error('当前版本至多支持一个并行任务组')
  }
  if (inclusiveCount > 1) {
    throw new Error('当前版本至多支持一个包含网关')
  }

  const nodes: WorkflowDslNode[] = [
    { code: 'start', type: 'START', name: '开始' },
  ]
  const edges: WorkflowDslEdge[] = []
  let prev = 'start'
  // 空画布仅保留开始→结束，便于新建草稿后再拖入节点
  if (!stages.length) {
    const emptyTitle = input.title.trim()
    if (!emptyTitle) {
      throw new Error('请填写流程标题')
    }
    nodes.push({ code: 'end', type: 'END', name: '结束' })
    edges.push({ from: 'start', to: 'end' })
    return {
      meta: {
        title: emptyTitle,
        category: input.category?.trim() || undefined,
        urgency: URGENCY_MAP[input.urgency ?? ''] ?? input.urgency ?? 'NORMAL',
        defKey: input.defKey?.trim() || undefined,
        startScopeType: input.startScopeType?.trim() || undefined,
        startScopeRefs:
          input.startScopeType?.trim().toUpperCase() === 'ALL'
            ? undefined
            : input.startScopeRefs?.trim() || undefined,
      },
      nodes,
      edges,
    }
  }
  let approveSeq = 0
  /** 互斥网关分支尚未汇合时，暂存分支编码，待下一审批或 END 接上 */
  let pendingGatewayBranches: string[] | null = null

  const connectFromPrev = (to: string) => {
    if (pendingGatewayBranches) {
      for (const branch of pendingGatewayBranches) {
        edges.push({ from: branch, to })
      }
      pendingGatewayBranches = null
    } else {
      edges.push({ from: prev, to })
    }
  }

  const pushApproveNode = (stage: LinearStage, fallbackCode: string) => {
    const assigneeType = stage.assigneeType || 'USER'
    const assigneeRef =
      assigneeType === 'MANAGER'
        ? stage.assigneeRef?.trim() || 'STARTER'
        : stage.assigneeRef.trim()
    if (assigneeType !== 'MANAGER' && !assigneeRef) {
      throw new Error(`审批阶段「${stage.title}」未配置审批人`)
    }
    approveSeq += 1
    const code =
      stage.nodeCode?.trim() || fallbackCode || `approve_${approveSeq}`
    nodes.push({
      code,
      type: 'APPROVE',
      name: stage.nodeName?.trim() || stage.title || code,
      assigneeType,
      assigneeRef,
      slaHours:
        stage.slaHours && stage.slaHours > 0 ? stage.slaHours : undefined,
      approveMode: stage.approveMode ?? 'SINGLE',
    })
    connectFromPrev(code)
    prev = code
    return code
  }

  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i]!
    if (stage.kind === 'gateway') {
      const branches = stage.branches ?? []
      if (branches.length < 2) {
        throw new Error('网关至少需要两条出边')
      }
      if (branches.filter((b) => b.defaultEdge).length !== 1) {
        throw new Error('网关必须恰好一条默认边')
      }
      const gwCode = stage.nodeCode?.trim() || `gateway_${i + 1}`
      nodes.push({
        code: gwCode,
        type: 'GATEWAY',
        name: stage.nodeName?.trim() || stage.title || '条件网关',
      })
      connectFromPrev(gwCode)

      const branchCodes: string[] = []
      for (const [bi, branch] of branches.entries()) {
        if (!branch.defaultEdge && !branch.conditionExpr?.trim()) {
          throw new Error(
            `非默认分支「${branch.nodeName || bi + 1}」须填写 SpEL 条件`
          )
        }
        if (!branch.assigneeRef?.trim()) {
          throw new Error(`网关分支 ${branch.nodeName || bi + 1} 未配置审批人`)
        }
        const code = branch.nodeCode?.trim() || `${gwCode}_b${bi + 1}`
        const branchAssigneeType =
          branch.assigneeType === 'ROLE' ? 'ROLE' : 'USER'
        nodes.push({
          code,
          type: 'APPROVE',
          name: branch.nodeName?.trim() || `分支${bi + 1}`,
          assigneeType: branchAssigneeType,
          assigneeRef: branch.assigneeRef.trim(),
          slaHours: 24,
          approveMode: 'SINGLE',
        })
        edges.push({
          from: gwCode,
          to: code,
          conditionExpr: branch.defaultEdge
            ? undefined
            : branch.conditionExpr!.trim(),
          defaultEdge: Boolean(branch.defaultEdge),
        })
        branchCodes.push(code)
      }
      pendingGatewayBranches = branchCodes
      prev = gwCode
      continue
    }

    if (stage.kind === 'service') {
      const url = stage.webhookUrl?.trim()
      if (!url) {
        throw new Error(`服务节点「${stage.title}」未填写 Webhook 地址`)
      }
      if (!/^https?:\/\//i.test(url)) {
        throw new Error(
          `服务节点「${stage.title}」地址须以 http:// 或 https:// 开头`
        )
      }
      const code = stage.nodeCode?.trim() || `service_${i + 1}`
      const timeoutMs =
        stage.webhookTimeoutMs && stage.webhookTimeoutMs > 0
          ? stage.webhookTimeoutMs
          : 5000
      nodes.push({
        code,
        type: 'SERVICE',
        name: stage.nodeName?.trim() || stage.title || '服务回调',
        config: JSON.stringify({
          url,
          method: 'POST',
          timeoutMs,
        }),
      })
      connectFromPrev(code)
      prev = code
      continue
    }

    if (stage.kind === 'cc') {
      const assigneeType = stage.assigneeType === 'ROLE' ? 'ROLE' : 'USER'
      const assigneeRef = stage.assigneeRef?.trim()
      if (!assigneeRef) {
        throw new Error(`抄送节点「${stage.title}」未配置抄送对象`)
      }
      const code = stage.nodeCode?.trim() || `cc_${i + 1}`
      nodes.push({
        code,
        type: 'CC',
        name: stage.nodeName?.trim() || stage.title || '抄送知会',
        assigneeType,
        assigneeRef,
      })
      connectFromPrev(code)
      prev = code
      continue
    }

    if (stage.kind === 'parallel' || stage.kind === 'inclusive') {
      const branches = stage.branches ?? []
      if (branches.length < 2) {
        throw new Error(
          stage.kind === 'inclusive'
            ? '包含网关至少需要两条分支'
            : '并行组至少需要两条分支'
        )
      }
      if (stage.kind === 'inclusive') {
        if (branches.filter((b) => b.defaultEdge).length !== 1) {
          throw new Error('包含网关必须恰好一条默认边')
        }
      }
      const forkCode =
        stage.nodeCode?.trim() ||
        `${stage.kind === 'inclusive' ? 'inclusive' : 'parallel'}_${i + 1}`
      const joinCode = `${forkCode}_join`
      nodes.push({
        code: forkCode,
        type: stage.kind === 'inclusive' ? 'INCLUSIVE' : 'PARALLEL',
        name:
          stage.nodeName?.trim() ||
          stage.title ||
          (stage.kind === 'inclusive' ? '包含网关' : '并行分叉'),
      })
      connectFromPrev(forkCode)
      nodes.push({
        code: joinCode,
        type: 'JOIN',
        name: stage.kind === 'inclusive' ? '包含汇合' : '并行汇合',
      })
      for (const [bi, branch] of branches.entries()) {
        if (
          stage.kind === 'inclusive' &&
          !branch.defaultEdge &&
          !branch.conditionExpr?.trim()
        ) {
          throw new Error(
            `包含分支「${branch.nodeName || bi + 1}」须填写 SpEL 条件`
          )
        }
        if (!branch.assigneeRef?.trim()) {
          throw new Error(
            `${stage.kind === 'inclusive' ? '包含' : '并行'}分支 ${branch.nodeName || bi + 1} 未配置审批人`
          )
        }
        const code = branch.nodeCode?.trim() || `${forkCode}_b${bi + 1}`
        const branchAssigneeType =
          branch.assigneeType === 'ROLE' ? 'ROLE' : 'USER'
        nodes.push({
          code,
          type: 'APPROVE',
          name:
            branch.nodeName?.trim() ||
            `${stage.kind === 'inclusive' ? '包含' : '并行'}${bi + 1}`,
          assigneeType: branchAssigneeType,
          assigneeRef: branch.assigneeRef.trim(),
          slaHours: 24,
          approveMode: 'SINGLE',
        })
        if (stage.kind === 'inclusive') {
          edges.push({
            from: forkCode,
            to: code,
            conditionExpr: branch.defaultEdge
              ? undefined
              : branch.conditionExpr!.trim(),
            defaultEdge: Boolean(branch.defaultEdge),
          })
        } else {
          edges.push({ from: forkCode, to: code })
        }
        edges.push({ from: code, to: joinCode })
      }
      prev = joinCode
      continue
    }

    pushApproveNode(stage, `approve_${i + 1}`)
  }

  nodes.push({ code: 'end', type: 'END', name: '结束' })
  connectFromPrev('end')

  const title = input.title.trim()
  if (!title) {
    throw new Error('请填写流程标题')
  }
  return {
    meta: {
      title,
      category: input.category?.trim() || undefined,
      urgency: URGENCY_MAP[input.urgency ?? ''] ?? input.urgency ?? 'NORMAL',
      defKey: input.defKey?.trim() || undefined,
      startScopeType: input.startScopeType?.trim() || undefined,
      startScopeRefs:
        input.startScopeType?.trim().toUpperCase() === 'ALL'
          ? undefined
          : input.startScopeRefs?.trim() || undefined,
    },
    nodes,
    edges,
  }
}

/**
 * 从 DSL 反解画布阶段（审批 + 至多一个互斥/包含网关 + 至多一个并行组）。
 */
export function dslToStages(dsl: WorkflowDsl): LinearStage[] {
  const nodes = dsl.nodes ?? []
  const edges = dsl.edges ?? []
  const byCode = new Map(nodes.map((n) => [n.code, n]))
  const gateways = nodes.filter((n) => n.type === 'GATEWAY')
  const inclusives = nodes.filter((n) => n.type === 'INCLUSIVE')
  const parallels = nodes.filter((n) => n.type === 'PARALLEL')
  if (gateways.length > 1) {
    throw new Error('当前版本仅支持回显含一个 GATEWAY 的定义')
  }
  if (inclusives.length > 1) {
    throw new Error('当前版本仅支持回显含一个 INCLUSIVE 的定义')
  }
  if (parallels.length > 1) {
    throw new Error('当前版本仅支持回显含一个 PARALLEL 的定义')
  }

  const branchApproveCodes = new Set<string>()
  for (const gw of [...gateways, ...inclusives, ...parallels]) {
    for (const e of edges.filter((edge) => edge.from === gw.code)) {
      branchApproveCodes.add(e.to)
    }
  }

  const stages: LinearStage[] = []
  let cursor = edges.find((e) => e.from === 'start')?.to
  const guard = new Set<string>()

  while (cursor && cursor !== 'end' && !guard.has(cursor)) {
    guard.add(cursor)
    const node = byCode.get(cursor)
    if (!node) break

    if (node.type === 'APPROVE') {
      if (!branchApproveCodes.has(cursor)) {
        stages.push(toApproveStage(node, stages.length))
      }
      cursor = edges.find((e) => e.from === cursor)?.to
      continue
    }

    if (node.type === 'SERVICE') {
      stages.push(toServiceStage(node, stages.length))
      cursor = edges.find((e) => e.from === cursor)?.to
      continue
    }

    if (node.type === 'CC') {
      stages.push({
        id: `s_${node.code}`,
        title: node.name || '抄送知会',
        nodeCode: node.code,
        nodeName: node.name || '抄送知会',
        body: '到达节点后向指定对象发送抄送，不阻塞审批推进',
        kind: 'cc',
        assigneeType: node.assigneeType === 'ROLE' ? 'ROLE' : 'USER',
        assigneeRef: node.assigneeRef ?? '',
      })
      cursor = edges.find((e) => e.from === cursor)?.to
      continue
    }

    if (node.type === 'GATEWAY') {
      const outEdges = edges.filter((e) => e.from === node.code)
      const branches: GatewayBranch[] = outEdges.map((edge) => {
        const target = byCode.get(edge.to)
        return {
          nodeCode: edge.to,
          nodeName: target?.name || edge.to,
          assigneeType: target?.assigneeType === 'ROLE' ? 'ROLE' : 'USER',
          assigneeRef: target?.assigneeRef ?? '',
          conditionExpr: edge.conditionExpr ?? undefined,
          defaultEdge: Boolean(edge.defaultEdge),
        }
      })
      stages.push({
        id: `s_${node.code}`,
        title: node.name || '条件网关',
        nodeCode: node.code,
        nodeName: node.name,
        body: '互斥条件网关',
        kind: 'gateway',
        assigneeType: 'USER',
        assigneeRef: '',
        branches,
      })
      const mergeTargets = outEdges
        .map((e) => edges.find((x) => x.from === e.to)?.to)
        .filter(Boolean) as string[]
      const uniqueMerge = [...new Set(mergeTargets)]
      if (uniqueMerge.length !== 1) {
        throw new Error('网关分支未汇合到同一后继，无法回显')
      }
      cursor = uniqueMerge[0]
      continue
    }

    if (node.type === 'PARALLEL' || node.type === 'INCLUSIVE') {
      const outEdges = edges.filter((e) => e.from === node.code)
      const inclusive = node.type === 'INCLUSIVE'
      const branches: GatewayBranch[] = outEdges.map((edge) => {
        const target = byCode.get(edge.to)
        return {
          nodeCode: edge.to,
          nodeName: target?.name || edge.to,
          assigneeType: target?.assigneeType === 'ROLE' ? 'ROLE' : 'USER',
          assigneeRef: target?.assigneeRef ?? '',
          conditionExpr: inclusive
            ? (edge.conditionExpr ?? undefined)
            : undefined,
          defaultEdge: inclusive ? Boolean(edge.defaultEdge) : undefined,
        }
      })
      stages.push({
        id: `s_${node.code}`,
        title: node.name || (inclusive ? '包含网关' : '并行任务组'),
        nodeCode: node.code,
        nodeName: node.name,
        body: inclusive ? '包含分叉 → 汇合' : '并行分叉 → 汇合',
        kind: inclusive ? 'inclusive' : 'parallel',
        assigneeType: 'USER',
        assigneeRef: '',
        branches,
      })
      const joinTargets = outEdges
        .map((e) => edges.find((x) => x.from === e.to)?.to)
        .filter(Boolean) as string[]
      const uniqueJoin = [...new Set(joinTargets)]
      if (uniqueJoin.length !== 1) {
        throw new Error(
          inclusive
            ? '包含分支未汇合到同一 JOIN，无法回显'
            : '并行分支未汇合到同一 JOIN，无法回显'
        )
      }
      const joinCode = uniqueJoin[0]!
      const joinNode = byCode.get(joinCode)
      if (!joinNode || joinNode.type !== 'JOIN') {
        throw new Error(
          inclusive ? '包含汇合点不是 JOIN' : '并行汇合点不是 JOIN'
        )
      }
      cursor = edges.find((e) => e.from === joinCode)?.to
      continue
    }

    if (node.type === 'JOIN') {
      cursor = edges.find((e) => e.from === cursor)?.to
      continue
    }

    cursor = edges.find((e) => e.from === cursor)?.to
  }

  return stages
}

function toApproveStage(node: WorkflowDslNode, index: number): LinearStage {
  return {
    id: `s_${node.code || index}`,
    title: node.name || `审批${index + 1}`,
    nodeCode: node.code,
    nodeName: node.name,
    body: `人工审批节点: ${node.name}`,
    kind: 'approve',
    assigneeType:
      node.assigneeType === 'ROLE'
        ? 'ROLE'
        : node.assigneeType === 'MANAGER'
          ? 'MANAGER'
          : 'USER',
    assigneeRef:
      node.assigneeType === 'MANAGER'
        ? node.assigneeRef?.trim() || 'STARTER'
        : (node.assigneeRef ?? ''),
    slaHours: node.slaHours ?? undefined,
    approveMode: normalizeApproveMode(node.approveMode),
  }
}

function toServiceStage(node: WorkflowDslNode, index: number): LinearStage {
  let webhookUrl = ''
  let webhookTimeoutMs = 5000
  if (node.config) {
    try {
      const parsed = JSON.parse(node.config) as {
        url?: string
        timeoutMs?: number
      }
      webhookUrl = parsed.url?.trim() || ''
      if (typeof parsed.timeoutMs === 'number' && parsed.timeoutMs > 0) {
        webhookTimeoutMs = parsed.timeoutMs
      }
    } catch {
      webhookUrl = ''
    }
  }
  return {
    id: `s_${node.code || index}`,
    title: node.name || `服务回调${index + 1}`,
    nodeCode: node.code,
    nodeName: node.name,
    body: webhookUrl ? `同步 Webhook: ${webhookUrl}` : '同步 Webhook 服务节点',
    kind: 'service',
    assigneeType: 'USER',
    assigneeRef: '',
    webhookUrl,
    webhookTimeoutMs,
  }
}

function normalizeApproveMode(value?: string | null): 'SINGLE' | 'ALL' | 'ANY' {
  if (value === 'ALL' || value === 'ANY') return value
  return 'SINGLE'
}

/** 默认空画布：不预置任何阶段，由编排者自行拖入。 */
export function emptyStages(_assigneeRef = ''): LinearStage[] {
  return []
}

/** 金额互斥网关阶段（可插入到已有串行画布中）。 */
export function amountGatewayStage(assigneeRef: string): LinearStage {
  return {
    id: `s_gw_${Math.random().toString(36).slice(2, 8)}`,
    title: '金额互斥网关',
    nodeCode: 'gw_amount',
    nodeName: '金额互斥网关',
    body: '互斥条件网关',
    kind: 'gateway',
    assigneeType: 'USER',
    assigneeRef: '',
    branches: [
      {
        nodeCode: 'approve_high',
        nodeName: '高额审批',
        assigneeType: 'USER',
        assigneeRef,
        conditionExpr: "#form['amount'] > 1000",
        defaultEdge: false,
      },
      {
        nodeCode: 'approve_low',
        nodeName: '低额审批',
        assigneeType: 'USER',
        assigneeRef,
        defaultEdge: true,
      },
    ],
  }
}

/** 并行任务组阶段（PARALLEL → 多 APPROVE → JOIN）。 */
export function parallelGroupStage(assigneeRef: string): LinearStage {
  const suffix = Math.random().toString(36).slice(2, 6)
  return {
    id: `s_par_${suffix}`,
    title: '并行任务组',
    nodeCode: `parallel_${suffix}`,
    nodeName: '并行任务组',
    body: '并行分叉 → 汇合',
    kind: 'parallel',
    assigneeType: 'USER',
    assigneeRef: '',
    branches: [
      {
        nodeCode: `par_a_${suffix}`,
        nodeName: '并行分支 A',
        assigneeType: 'USER',
        assigneeRef,
      },
      {
        nodeCode: `par_b_${suffix}`,
        nodeName: '并行分支 B',
        assigneeType: 'USER',
        assigneeRef,
      },
    ],
  }
}

/** 同步 Webhook 服务节点。 */
export function serviceWebhookStage(url = ''): LinearStage {
  const suffix = Math.random().toString(36).slice(2, 6)
  return {
    id: `s_svc_${suffix}`,
    title: '服务回调',
    nodeCode: `service_${suffix}`,
    nodeName: '服务回调',
    body: url ? `同步 Webhook: ${url}` : '同步调用外部 Webhook，失败则整段回滚',
    kind: 'service',
    assigneeType: 'USER',
    assigneeRef: '',
    webhookUrl: url,
    webhookTimeoutMs: 5000,
  }
}

/** 包含网关阶段（INCLUSIVE → 命中多 APPROVE → JOIN）。 */
export function inclusiveGatewayStage(assigneeRef: string): LinearStage {
  const suffix = Math.random().toString(36).slice(2, 6)
  return {
    id: `s_inc_${suffix}`,
    title: '包含网关',
    nodeCode: `inclusive_${suffix}`,
    nodeName: '包含网关',
    body: '包含分叉 → 汇合',
    kind: 'inclusive',
    assigneeType: 'USER',
    assigneeRef: '',
    branches: [
      {
        nodeCode: `inc_legal_${suffix}`,
        nodeName: '法务复核',
        assigneeType: 'USER',
        assigneeRef,
        conditionExpr: "#form['needLegal'] == true",
        defaultEdge: false,
      },
      {
        nodeCode: `inc_finance_${suffix}`,
        nodeName: '财务复核',
        assigneeType: 'USER',
        assigneeRef,
        conditionExpr: "#form['needFinance'] == true",
        defaultEdge: false,
      },
      {
        nodeCode: `inc_fallback_${suffix}`,
        nodeName: '兜底审批',
        assigneeType: 'USER',
        assigneeRef,
        defaultEdge: true,
      },
    ],
  }
}

/** @deprecated 使用 amountGatewayStage */
export function amountGatewayStages(assigneeRef: string): LinearStage[] {
  return [amountGatewayStage(assigneeRef)]
}

const FORM_KEY_RE = /#form\['([^']+)'\]/g

/**
 * 从互斥/包含网关分支 SpEL 中提取发起表单字段名（去重保序）。
 */
export function collectGatewayFormFields(stages: LinearStage[]): string[] {
  const keys: string[] = []
  const seen = new Set<string>()
  for (const stage of stages) {
    if (stage.kind !== 'gateway' && stage.kind !== 'inclusive') continue
    for (const branch of stage.branches ?? []) {
      const expr = branch.conditionExpr ?? ''
      FORM_KEY_RE.lastIndex = 0
      let match: RegExpExecArray | null
      while ((match = FORM_KEY_RE.exec(expr)) !== null) {
        const key = match[1]?.trim()
        if (!key || seen.has(key)) continue
        seen.add(key)
        keys.push(key)
      }
    }
  }
  return keys
}
