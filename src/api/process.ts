import { request } from '@/api/http'

/** 统一分页响应。 */
export type ProcessPage<T> = {
  records: T[]
  total: number | string
  current: number | string
  size: number | string
}

export type WorkflowDslMeta = {
  title: string
  category?: string
  urgency?: string
  defKey?: string
  /** 画布 DSL 规范版本 */
  dslVersion?: number
}

export type WorkflowDslNode = {
  code: string
  type: 'START' | 'APPROVE' | 'END' | 'SERVICE' | string
  name: string
  assigneeType?: string | null
  assigneeRef?: string | null
  slaHours?: number | null
  /** SINGLE / ALL / ANY */
  approveMode?: string | null
  /** SERVICE：{"url","method","timeoutMs"} JSON 字符串 */
  config?: string | null
}

export type WorkflowDslEdge = {
  from: string
  to: string
  conditionExpr?: string | null
  defaultEdge?: boolean | null
}

export type WorkflowDsl = {
  meta: WorkflowDslMeta
  nodes: WorkflowDslNode[]
  edges: WorkflowDslEdge[]
}

export type FlowDefinitionSummary = {
  id: string
  defKey: string
  version: number
  status: string
  title: string
  category?: string
  urgency?: string
  publishedAt?: string | null
  createTime?: string
  updateTime?: string
}

export type FlowDefinitionDetail = FlowDefinitionSummary & {
  dsl: WorkflowDsl
}

export type FlowInstanceSummary = {
  id: string
  bizNo: string
  defKey: string
  defTitle?: string
  status: string
  starterUserId?: string
  starterNickname?: string
  startedAt?: string
  endedAt?: string | null
}

export type FlowTask = {
  id: string
  instanceId: string
  bizNo?: string
  defKey?: string
  defTitle?: string
  nodeCode: string
  nodeName: string
  /** APPROVE / CC */
  taskKind?: string
  /** 加签来源任务 ID */
  sourceTaskId?: string | null
  status: string
  assigneeUserId?: string
  assigneeNickname?: string
  commentText?: string | null
  dueTime?: string | null
  completedAt?: string | null
  createTime?: string
}

export type FlowInstanceDetail = {
  id: string
  definitionId: string
  defKey: string
  defVersion: number
  defTitle?: string
  bizNo: string
  status: string
  starterUserId?: string
  starterNickname?: string
  currentNodeCode?: string
  formJson?: string | null
  startedAt?: string
  endedAt?: string | null
  timeline: FlowTask[]
}

export type CompleteTaskInput = {
  decision: 'APPROVED' | 'REJECTED'
  comment?: string
  /** 退回目标节点；仅 REJECTED 时有效，须在节点 rejectTargets 白名单内 */
  rejectToNode?: string
}

export type TransferTaskInput = {
  targetUserId: string
  comment?: string
}

export type CcTaskInput = {
  userIds: string[]
  comment?: string
}

export type AddSignTaskInput = {
  userIds: string[]
  comment?: string
}

export type StartInstanceInput = {
  defKey: string
  formJson?: string
}

type PageQuery = {
  current?: number
  size?: number
}

function toQuery(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue
    search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const definitionsApi = {
  page: (query: PageQuery & { status?: string; keyword?: string } = {}) =>
    request<ProcessPage<FlowDefinitionSummary>>(
      `/api/process/definitions${toQuery({
        current: query.current ?? 1,
        size: query.size ?? 20,
        status: query.status,
        keyword: query.keyword,
      })}`
    ),
  publishLogs: (defKey: string, query: PageQuery = {}) =>
    request<ProcessPage<FlowDefPublishLog>>(
      `/api/process/definitions/publish-logs${toQuery({
        defKey,
        current: query.current ?? 1,
        size: query.size ?? 20,
      })}`
    ),
  get: (id: string) =>
    request<FlowDefinitionDetail>(`/api/process/definitions/${id}`),
  create: (dsl: WorkflowDsl) =>
    request<FlowDefinitionDetail>('/api/process/definitions', 'POST', dsl),
  update: (id: string, dsl: WorkflowDsl) =>
    request<FlowDefinitionDetail>(`/api/process/definitions/${id}`, 'PUT', dsl),
  publish: (id: string) =>
    request<FlowDefinitionDetail>(`/api/process/definitions/${id}/publish`, 'POST'),
}

export const instancesApi = {
  page: (query: PageQuery & {
    status?: string
    mine?: boolean
    keyword?: string
  } = {}) =>
    request<ProcessPage<FlowInstanceSummary>>(
      `/api/process/instances${toQuery({
        current: query.current ?? 1,
        size: query.size ?? 20,
        status: query.status,
        mine: query.mine,
        keyword: query.keyword,
      })}`
    ),
  get: (id: string) =>
    request<FlowInstanceDetail>(`/api/process/instances/${id}`),
  start: (input: StartInstanceInput) =>
    request<FlowInstanceDetail>('/api/process/instances', 'POST', input),
}

export const tasksApi = {
  mine: (query: PageQuery & { status?: string; kind?: string } = {}) =>
    request<ProcessPage<FlowTask>>(
      `/api/process/tasks/mine${toQuery({
        current: query.current ?? 1,
        size: query.size ?? 20,
        status: query.status,
        kind: query.kind,
      })}`
    ),
  complete: (id: string, input: CompleteTaskInput) =>
    request<FlowInstanceDetail>(`/api/process/tasks/${id}/complete`, 'POST', input),
  transfer: (id: string, input: TransferTaskInput) =>
    request<FlowInstanceDetail>(`/api/process/tasks/${id}/transfer`, 'POST', input),
  cc: (id: string, input: CcTaskInput) =>
    request<FlowInstanceDetail>(`/api/process/tasks/${id}/cc`, 'POST', input),
  read: (id: string) =>
    request<FlowTask>(`/api/process/tasks/${id}/read`, 'POST'),
  addSign: (id: string, input: AddSignTaskInput) =>
    request<FlowInstanceDetail>(`/api/process/tasks/${id}/add-sign`, 'POST', input),
}

export type ArchiveTimelineItem = {
  taskId?: string
  nodeCode?: string
  nodeName?: string
  assigneeUserId?: string
  assigneeNickname?: string
  status?: string
  comment?: string | null
  dueTime?: string | null
  completedAt?: string | null
  createTime?: string | null
}

export type ArchiveVariableItem = {
  scope?: string
  nodeCode?: string | null
  key?: string
  value?: string | null
}

/** 归档快照（v1 / v2；v2 含 variables）。 */
export type ArchiveSnapshot = {
  schemaVersion: number
  archivedAt?: string
  instance?: {
    id?: string
    bizNo?: string
    status?: string
    starterUserId?: string
    starterNickname?: string
    startedAt?: string
    endedAt?: string | null
    formJson?: string | null
  }
  definition?: {
    id?: string
    defKey?: string
    version?: number
    title?: string
    category?: string
    urgency?: string
  }
  timeline?: ArchiveTimelineItem[]
  /** Schema v2：流程变量快照 */
  variables?: ArchiveVariableItem[]
}

/** @deprecated 使用 ArchiveSnapshot */
export type ArchiveSnapshotV1 = ArchiveSnapshot

export type FlowArchiveSummary = {
  id: string
  instanceId: string
  bizNo: string
  defKey: string
  defVersion: number
  defTitle?: string
  status: string
  starterUserId?: string
  starterNickname?: string
  schemaVersion: number
  archivedAt?: string
}

export type FlowArchiveDetail = FlowArchiveSummary & {
  definitionId: string
  /** 按 schemaVersion 路由后的快照（v1/v2） */
  snapshot: ArchiveSnapshot | Record<string, unknown>
  snapshotJson: string
}

export type FlowOutbox = {
  id: string
  instanceId: string
  nodeCode: string
  url: string
  method: string
  status: string
  attemptCount?: number
  nextRetryAt?: string | null
  lastError?: string | null
  responseBody?: string | null
  timeoutMs?: number | null
  createTime?: string
  updateTime?: string
}

export const outboxApi = {
  page: (query: PageQuery & { status?: string; instanceId?: string } = {}) =>
    request<ProcessPage<FlowOutbox>>(
      `/api/process/outbox${toQuery({
        current: query.current ?? 1,
        size: query.size ?? 20,
        status: query.status,
        instanceId: query.instanceId,
      })}`
    ),
  retry: (id: string) =>
    request<FlowOutbox>(`/api/process/outbox/${id}/retry`, 'POST'),
  skip: (id: string, reason: string) =>
    request<FlowInstanceDetail>(`/api/process/outbox/${id}/skip`, 'POST', {
      reason,
    }),
}

export type FlowDefSemanticChange = {
  kind: string
  target: string
  before?: string | null
  after?: string | null
}

export type FlowDefPublishLog = {
  id: string
  defKey: string
  definitionId: string
  fromVersion: number
  toVersion: number
  actorUserId?: string | null
  changes: FlowDefSemanticChange[]
  createTime?: string
}

export const archivesApi = {
  page: (query: PageQuery & {
    status?: string
    mine?: boolean
    keyword?: string
  } = {}) =>
    request<ProcessPage<FlowArchiveSummary>>(
      `/api/process/archives${toQuery({
        current: query.current ?? 1,
        size: query.size ?? 20,
        status: query.status,
        mine: query.mine,
        keyword: query.keyword,
      })}`
    ),
  get: (id: string) =>
    request<FlowArchiveDetail>(`/api/process/archives/${id}`),
  getByInstance: (instanceId: string) =>
    request<FlowArchiveDetail>(`/api/process/archives/by-instance/${instanceId}`),
  rebuild: (instanceId: string) =>
    request<FlowArchiveDetail>(
      `/api/process/archives/rebuild/${instanceId}`,
      'POST'
    ),
}
