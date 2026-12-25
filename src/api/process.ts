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
  /** 适用发起范围：ALL / DEPT / POSITION / USER */
  startScopeType?: string
  /** 发起范围引用，部门 / 岗位 / 用户 ID，逗号分隔 */
  startScopeRefs?: string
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
  nodeCount?: number
}

export type FlowDefinitionDetail = FlowDefinitionSummary & {
  dsl: WorkflowDsl
  /** 表单编排 Schema JSON（label/key/控件定义） */
  formSchemaJson?: string | null
}

/** 定义 DSL 中引用的审批人用户摘要（服务端扫描补全）。 */
export type FlowAssigneeUser = {
  id: string
  userCode?: string
  nickname?: string
  username?: string | null
  avatarFileId?: string | null
  primaryDepartmentName?: string | null
  primaryPositionName?: string | null
}

/** 定义 DSL 中引用的审批角色摘要。 */
export type FlowAssigneeRole = {
  id: string
  roleCode: string
  roleName: string
}

/** 发起预览用的审批人目录（避免全量拉 /api/users、/api/roles）。 */
export type FlowDefinitionAssigneeCatalog = {
  users: FlowAssigneeUser[]
  roles: FlowAssigneeRole[]
}

/** 下线策略：平滑过渡保留原版本绑定，强制迁移改绑到另一已发布版本。 */
export type DeprecateStrategy = 'SMOOTH' | 'MIGRATE'

/** 下线预览。 */
export type DeprecationPreview = {
  runningInstanceCount: number | string
}

/** 下线结果。 */
export type DeprecateDefinitionResult = {
  id: string
  status: string
  strategy: DeprecateStrategy
  runningInstanceCount: number | string
  migratedInstanceCount: number | string
  targetDefinitionId?: string | null
}

/** 列表页顶部统计。 */
export type ProcessDefinitionStats = {
  total: number | string
  published: number | string
  draft: number | string
  deprecated: number | string
  runningInstances: number | string
  runningByDefKey: Array<{ defKey: string; count: number | string }>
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
  category?: string | null
  urgency?: string | null
  formTitle?: string | null
  starterUserId?: string | null
  starterNickname?: string | null
  starterDepartmentName?: string | null
  startedAt?: string | null
}

/** 后端按 ID 组装后的表单展示字段。 */
export type FlowFormFieldView = {
  key: string
  label: string
  type?: string
  displayValue: string
  rawValue?: string | null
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
  /** 表单展示字段（部门/人员等已在服务端解析） */
  formFields?: FlowFormFieldView[]
  startedAt?: string
  endedAt?: string | null
  timeline: FlowTask[]
  category?: string | null
  urgency?: string | null
  formTitle?: string | null
  starterDepartmentName?: string | null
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

function toQuery(
  params: Record<string, string | number | boolean | undefined>
) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue
    search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const definitionsApi = {
  page: (
    query: PageQuery & {
      status?: string
      keyword?: string
      defKey?: string
    } = {}
  ) =>
    request<ProcessPage<FlowDefinitionSummary>>(
      `/api/process/definitions${toQuery({
        current: query.current ?? 1,
        size: query.size ?? 20,
        status: query.status,
        keyword: query.keyword,
        defKey: query.defKey,
      })}`
    ),
  /** 按状态全量列表（无分页；发起页取已发布定义）。 */
  listByStatus: (status: string) =>
    request<FlowDefinitionSummary[]>(
      `/api/process/definitions/list${toQuery({ status })}`
    ),
  /** 列表页顶部统计：定义状态计数 + 在途实例汇总。 */
  stats: () =>
    request<ProcessDefinitionStats>('/api/process/definitions/stats'),
  /** 同定义键下全部版本（含草稿/已发布/已废弃）。 */
  versions: (defKey: string) =>
    request<FlowDefinitionSummary[]>(
      `/api/process/definitions/versions${toQuery({ defKey })}`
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
  /** 扫描 DSL 审批人引用并补全展示（发起预览用）。 */
  assigneeCatalog: (id: string) =>
    request<FlowDefinitionAssigneeCatalog>(
      `/api/process/definitions/${id}/assignee-catalog`
    ),
  create: (dsl: WorkflowDsl) =>
    request<FlowDefinitionDetail>('/api/process/definitions', 'POST', dsl),
  update: (id: string, dsl: WorkflowDsl) =>
    request<FlowDefinitionDetail>(`/api/process/definitions/${id}`, 'PUT', dsl),
  /** 基于已有版本复制为新草稿（编辑已发布版本时使用）。 */
  forkDraft: (id: string) =>
    request<FlowDefinitionDetail>(
      `/api/process/definitions/${id}/fork-draft`,
      'POST'
    ),
  publish: (id: string) =>
    request<FlowDefinitionDetail>(
      `/api/process/definitions/${id}/publish`,
      'POST'
    ),
  /** 删除未被实例引用的流程定义版本。 */
  remove: (id: string) =>
    request<void>(`/api/process/definitions/${id}`, 'DELETE'),
  /** 下线前统计该版本运行中实例。 */
  deprecationPreview: (id: string) =>
    request<DeprecationPreview>(`/api/process/definitions/${id}/deprecation`),
  /** 下线已发布版本。SMOOTH 保留在途绑定，MIGRATE 改绑到另一已发布版本。 */
  deprecate: (id: string, strategy: DeprecateStrategy) =>
    request<DeprecateDefinitionResult>(
      `/api/process/definitions/${id}/deprecate`,
      'POST',
      { strategy }
    ),
  /** 保存并关联自定义表单 Schema。 */
  saveFormSchema: (id: string, formSchemaJson: string) =>
    request<FlowDefinitionDetail>(
      `/api/process/definitions/${id}/form-schema`,
      'PUT',
      { formSchemaJson }
    ),
}

export type FlowRecentStart = {
  defKey: string
  startedAt?: string
}

export type FlowStartDraft = {
  id: string
  definitionId?: string | null
  defKey: string
  defVersion?: number | null
  defTitle?: string | null
  title?: string | null
  category?: string | null
  saveMethod: 'AUTO' | 'MANUAL' | string
  urgency?: string | null
  formJson?: string | null
  filledCount?: number | null
  totalCount?: number | null
  attachmentCount?: number | null
  summaryText?: string | null
  updateTime?: string | null
  createTime?: string | null
}

export type SaveStartDraftInput = {
  id?: string
  defKey: string
  title?: string
  saveMethod: 'AUTO' | 'MANUAL'
  urgency?: string
  formJson?: string
  filledCount?: number
  totalCount?: number
  attachmentCount?: number
  summaryText?: string
}

export const instancesApi = {
  page: (
    query: PageQuery & {
      status?: string
      mine?: boolean
      keyword?: string
    } = {}
  ) =>
    request<ProcessPage<FlowInstanceSummary>>(
      `/api/process/instances${toQuery({
        current: query.current ?? 1,
        size: query.size ?? 20,
        status: query.status,
        mine: query.mine,
        keyword: query.keyword,
      })}`
    ),
  /** 当前用户最近发起过的流程定义键。 */
  recentStarts: (limit = 8) =>
    request<FlowRecentStart[]>(
      `/api/process/instances/recent-starts${toQuery({ limit })}`
    ),
  get: (id: string) =>
    request<FlowInstanceDetail>(`/api/process/instances/${id}`),
  start: (input: StartInstanceInput) =>
    request<FlowInstanceDetail>('/api/process/instances', 'POST', input),
}

export const startDraftsApi = {
  list: () => request<FlowStartDraft[]>('/api/process/instance-drafts'),
  get: (id: string) =>
    request<FlowStartDraft>(`/api/process/instance-drafts/${id}`),
  byDefKey: (defKey: string) =>
    request<FlowStartDraft | null>(
      `/api/process/instance-drafts/by-def-key${toQuery({ defKey })}`
    ),
  save: (input: SaveStartDraftInput) =>
    request<FlowStartDraft>('/api/process/instance-drafts', 'POST', input),
  remove: (id: string) =>
    request<void>(`/api/process/instance-drafts/${id}`, 'DELETE'),
  batchDelete: (ids: string[]) =>
    request<number>('/api/process/instance-drafts/batch-delete', 'POST', {
      ids,
    }),
}

export type ProcessTaskMineStats = {
  pendingCount: number
  urgentCount: number
}

/** 流程选人目录用户（含部门归属，不受用户管理数据权限裁剪）。 */
export type ProcessDirectoryUser = {
  id: string
  userCode: string
  nickname?: string | null
  username?: string | null
  avatarFileId?: string | null
  primaryDepartmentId?: string | null
  primaryDepartmentName?: string | null
  departmentIds?: string[]
  primaryPositionName?: string | null
}

/** 流程选人目录部门。 */
export type ProcessDirectoryDepartment = {
  id: string
  parentId?: string | null
  deptCode: string
  deptName: string
  sortOrder: number
  status: number
  memberCount?: number
}

export type ProcessAssigneeDirectory = {
  users: ProcessDirectoryUser[]
  departments: ProcessDirectoryDepartment[]
}

export const processDirectoryApi = {
  /** 转办 / 加签 / 抄送 / 发起表单 / 模型编排选人目录。 */
  get: () => request<ProcessAssigneeDirectory>('/api/process/directory'),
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
  /** 我的待办统计（仅计数）。 */
  mineStats: () =>
    request<ProcessTaskMineStats>('/api/process/tasks/mine/stats'),
  complete: (id: string, input: CompleteTaskInput) =>
    request<FlowInstanceDetail>(
      `/api/process/tasks/${id}/complete`,
      'POST',
      input
    ),
  transfer: (id: string, input: TransferTaskInput) =>
    request<FlowInstanceDetail>(
      `/api/process/tasks/${id}/transfer`,
      'POST',
      input
    ),
  cc: (id: string, input: CcTaskInput) =>
    request<FlowInstanceDetail>(`/api/process/tasks/${id}/cc`, 'POST', input),
  read: (id: string) =>
    request<FlowTask>(`/api/process/tasks/${id}/read`, 'POST'),
  addSign: (id: string, input: AddSignTaskInput) =>
    request<FlowInstanceDetail>(
      `/api/process/tasks/${id}/add-sign`,
      'POST',
      input
    ),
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
  category?: string | null
  formTitle?: string | null
  startedAt?: string | null
  endedAt?: string | null
  archiveNo?: string | null
}

export type FlowArchiveDetail = FlowArchiveSummary & {
  definitionId: string
  /** 按 schemaVersion 路由后的快照（v1/v2） */
  snapshot: ArchiveSnapshot | Record<string, unknown>
  snapshotJson: string
  /** 表单展示字段（部门/人员等已在服务端解析） */
  formFields?: FlowFormFieldView[]
  contentHash?: string | null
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
  page: (
    query: PageQuery & {
      status?: string
      mine?: boolean
      keyword?: string
    } = {}
  ) =>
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
    request<FlowArchiveDetail>(
      `/api/process/archives/by-instance/${instanceId}`
    ),
  rebuild: (instanceId: string) =>
    request<FlowArchiveDetail>(
      `/api/process/archives/rebuild/${instanceId}`,
      'POST'
    ),
}
