import { useMemo, useState, type ReactNode } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  definitionsApi,
  instancesApi,
  type FlowDefinitionDetail,
  type FlowDefinitionSummary,
} from '@/api/process'
import { departmentsApi, rolesApi, usersApi } from '@/api/system'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Sheet } from '@/components/ui/sheet'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { SurfaceCard } from '@/components/business/surface-card'
import {
  RoleAssigneePicker,
  UserAssigneePicker,
} from '@/features/process/assignee-pickers'
import {
  amountGatewayStage,
  collectGatewayFormFields,
  dslToStages,
  emptyStages,
  inclusiveGatewayStage,
  parallelGroupStage,
  serviceWebhookStage,
  stagesToDsl,
  type GatewayBranch,
  type LinearStage,
} from '@/features/process/dsl-mapper'

const STRUCTURE = [
  {
    id: 'start',
    mark: '起',
    markClass: 'bg-status-success-bg-light text-status-success',
    label: '开始/结束节点',
    hint: '发起触点与终态归档',
  },
  {
    id: 'branch',
    mark: '分',
    markClass: 'bg-secondary-fixed text-secondary',
    label: '审批分支块',
    hint: '大阶段与多路决策流',
  },
  {
    id: 'parallel',
    mark: '并',
    markClass: 'bg-surface-container-high text-on-surface',
    label: '并行任务组',
    hint: '同时派发协同处理',
  },
  {
    id: 'inclusive',
    mark: '含',
    markClass: 'bg-status-info-bg-light text-status-info',
    label: '包含网关',
    hint: '多条件同时激活后汇合',
  },
  {
    id: 'sub',
    mark: '子',
    markClass: 'bg-primary text-primary-foreground',
    label: '子流程容器',
    hint: '嵌套调用独立流程模版',
  },
] as const

const NODES = [
  {
    id: 'approve',
    mark: '审',
    markClass: 'bg-secondary text-on-secondary',
    label: '人工审批卡片',
    hint: '支持单签/会签/或签',
    core: true,
  },
  {
    id: 'gateway',
    mark: '关',
    markClass: 'bg-status-warning-bg-light text-status-warning',
    label: '条件路由网关',
    hint: '排他/包含条件规则分支',
    core: false,
  },
  {
    id: 'service',
    mark: '服',
    markClass: 'bg-status-info-bg-light text-status-info',
    label: '自动化服务接口',
    hint: 'Webhook / 脚本调用',
    core: false,
  },
  {
    id: 'cc',
    mark: '抄',
    markClass: 'bg-surface-container-high text-on-surface-variant',
    label: '抄送/站内信通知',
    hint: '多通道异步结果告知',
    core: false,
  },
] as const

/** 节点库拖拽载荷：拖到画布后按 group + id 落成阶段。 */
type PaletteDragData = {
  type: 'palette'
  group: 'structure' | 'nodes'
  id: string
  label: string
  hint: string
  mark: string
  markClass: string
  core?: boolean
}

function isPaletteDragData(data: unknown): data is PaletteDragData {
  return Boolean(
    data &&
      typeof data === 'object' &&
      (data as PaletteDragData).type === 'palette' &&
      typeof (data as PaletteDragData).id === 'string'
  )
}

const CATEGORIES = ['IT权限', '财务审批', '版本发版', '安全审计'] as const
const URGENCY = ['常规', '重要关注', '紧急阻断'] as const
const SCOPE = [
  { id: 'all', icon: 'public', label: '全员发起', hint: '组织全员可见' },
  { id: 'dept', icon: 'domain', label: '指定部门', hint: '研发 / 运维团队' },
  { id: 'post', icon: 'badge', label: '指定岗位', hint: '按职权规则' },
  { id: 'user', icon: 'person_search', label: '特定用户', hint: '单点定向白名单' },
] as const

const DECISIONS = [
  { id: 'SINGLE', icon: 'person', label: '单人审批' },
  { id: 'ALL', icon: 'group', label: '全员会签' },
  { id: 'ANY', icon: 'how_to_reg', label: '或签任一' },
] as const

const ASSIGNEE_SOURCES = [
  { id: 'USER', label: '指定用户' },
  { id: 'ROLE', label: '角色池' },
  { id: 'MANAGER', label: '部门主管' },
] as const

type ConditionRow = {
  id: string
  field: string
  operator: string
  value: string
}

type BranchRule = {
  id: string
  name: string
  priority: number
  target: string
  logic: 'and' | 'or'
  kind: 'rule' | 'default'
  rows: ConditionRow[]
}

const CONDITION_FIELDS = [
  'apply.privilege_type',
  'apply.server_env',
  'apply.duration_days',
  'apply.privilege_level',
] as const

const CONDITION_OPS = [
  { id: 'IN', label: '包含任一 (IN)' },
  { id: '==', label: '等于 (==)' },
  { id: '!=', label: '不等于 (!=)' },
  { id: '<=', label: '小于等于 (<=)' },
  { id: '>=', label: '大于等于 (>=)' },
  { id: '>', label: '大于 (>)' },
  { id: '<', label: '小于 (<)' },
] as const

const INITIAL_BRANCHES: BranchRule[] = [
  {
    id: 'b1',
    name: '生产环境特权申请',
    priority: 1,
    target: '安全合规部负责人审批 (SEC_AUDITOR)',
    logic: 'and',
    kind: 'rule',
    rows: [
      {
        id: 'r1',
        field: 'apply.privilege_type',
        operator: 'IN',
        value: 'ROOT,SUDO',
      },
      {
        id: 'r2',
        field: 'apply.server_env',
        operator: '==',
        value: 'PROD',
      },
    ],
  },
  {
    id: 'b2',
    name: '测试与临时只读日志权限',
    priority: 2,
    target: '技术委员会集体复核 (TECH_COMMITTEE)',
    logic: 'and',
    kind: 'rule',
    rows: [
      {
        id: 'r3',
        field: 'apply.duration_days',
        operator: '<=',
        value: '30',
      },
      {
        id: 'r4',
        field: 'apply.server_env',
        operator: '!=',
        value: 'PROD',
      },
    ],
  },
  {
    id: 'b3',
    name: '兜底流向 (Default Route)',
    priority: 3,
    target: '直属领导直接归档 / 补充材料',
    logic: 'and',
    kind: 'default',
    rows: [],
  },
]

function newConditionRow(): ConditionRow {
  return {
    id: Math.random().toString(36).slice(2, 10),
    field: 'apply.privilege_type',
    operator: '==',
    value: '',
  }
}

function rowExpression(row: ConditionRow) {
  if (row.operator === 'IN') {
    const parts = row.value
      .split(/[,，]/)
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => JSON.stringify(part))
    return `${row.field} in [${parts.join(', ')}]`
  }
  const numeric = /^-?\d+(\.\d+)?$/.test(row.value.trim())
  const value = numeric ? row.value.trim() : JSON.stringify(row.value)
  return `${row.field} ${row.operator} ${value}`
}

function branchExpression(branch: BranchRule) {
  if (branch.kind === 'default') return ''
  const joiner = branch.logic === 'and' ? ' && ' : ' || '
  return branch.rows.map(rowExpression).join(joiner)
}

const CASES = [
  {
    id: 'A',
    label: '用例 A: 生产机 ROOT 特权',
    ok: true,
    hit: '生产环境特权申请',
    privilege: 'ROOT',
    env: 'PROD',
    level: 'P7',
    reason: '双十一生产链路扩容应急排障',
    elapsed: '1.8ms',
  },
  {
    id: 'B',
    label: '用例 B: 测试环境只读日志排查',
    ok: true,
    hit: '测试与临时只读日志权限',
    privilege: 'READ',
    env: 'TEST',
    level: 'P5',
    reason: '测试环境只读日志排查',
    elapsed: '1.2ms',
  },
  {
    id: 'C',
    label: '用例 C: 默认兜底分支',
    ok: true,
    hit: '兜底流向 (Default Route)',
    privilege: 'GUEST',
    env: 'DEV',
    level: 'P4',
    reason: '未命中显式分支，走兜底',
    elapsed: '0.9ms',
  },
  {
    id: 'D',
    label: '用例 D: 异常错误用例',
    ok: false,
    hit: '',
    privilege: '1002',
    env: 'PR0D',
    level: 'P7',
    reason: '双十一测试提权快速放行',
    elapsed: '0.4ms',
  },
] as const

type CaseId = (typeof CASES)[number]['id']

type Stage = LinearStage & {
  kind: 'approve' | 'gateway' | 'parallel' | 'inclusive' | 'service' | 'auto'
  preset: boolean
  notes: string[]
}

const INITIAL_STAGES: Stage[] = emptyStages().map((stage) => ({
  ...stage,
  kind: 'approve' as const,
  preset: false,
  notes: [],
}))

function countNodes(stages: Stage[]) {
  return stages.length + 2
}

function toLinearStages(stages: Stage[]): LinearStage[] {
  return stages
    .filter(
      (stage) =>
        stage.kind === 'approve' ||
        stage.kind === 'gateway' ||
        stage.kind === 'parallel' ||
        stage.kind === 'inclusive' ||
        stage.kind === 'service'
    )
    .map(
      ({
        id,
        title,
        nodeCode,
        nodeName,
        body,
        kind,
        assigneeType,
        assigneeRef,
        slaHours,
        approveMode,
        branches,
        webhookUrl,
        webhookTimeoutMs,
      }) => ({
        id,
        title,
        nodeCode,
        nodeName,
        body,
        kind:
          kind === 'gateway'
            ? 'gateway'
            : kind === 'parallel'
              ? 'parallel'
              : kind === 'inclusive'
                ? 'inclusive'
                : kind === 'service'
                  ? 'service'
                  : 'approve',
        assigneeType,
        assigneeRef,
        slaHours,
        approveMode: approveMode ?? 'SINGLE',
        branches,
        webhookUrl,
        webhookTimeoutMs,
      })
    )
}

function fromDetail(detail: FlowDefinitionDetail): {
  title: string
  category: string
  urgency: string
  stages: Stage[]
} {
  const mapped = dslToStages(detail.dsl).map((stage) => ({
    ...stage,
    kind: (stage.kind ?? 'approve') as Stage['kind'],
    preset: false,
    notes: [] as string[],
  }))
  return {
    title: detail.title || detail.dsl.meta.title,
    category: detail.category || detail.dsl.meta.category || CATEGORIES[0],
    urgency:
      detail.urgency === 'IMPORTANT'
        ? '重要关注'
        : detail.urgency === 'URGENT'
          ? '紧急阻断'
          : '常规',
    stages: mapped.length ? mapped : INITIAL_STAGES,
  }
}

function nextId(prefix: string) {
  return `${prefix}${Math.random().toString(36).slice(2, 8)}`
}

export function ProcessModelsPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [definitionId, setDefinitionId] = useState<string>()
  const [defKey, setDefKey] = useState<string>()
  const [defStatus, setDefStatus] = useState<string>('DRAFT')
  const [title, setTitle] = useState('串行审批流程')
  const [category, setCategory] =
    useState<(typeof CATEGORIES)[number]>('IT权限')
  const [urgency, setUrgency] = useState<(typeof URGENCY)[number]>('常规')
  const [scope, setScope] = useState<(typeof SCOPE)[number]['id']>('dept')
  const [stages, setStages] = useState(INITIAL_STAGES)
  const [selected, setSelected] = useState(0)
  const [folded, setFolded] = useState<Record<string, boolean>>({})
  const [propTab, setPropTab] = useState<'node' | 'global'>('node')
  const [simulator, setSimulator] = useState(false)
  const [caseId, setCaseId] = useState<CaseId>('D')
  const [contextView, setContextView] = useState<'form' | 'json'>('json')
  const [running, setRunning] = useState(false)
  const [expression, setExpression] = useState("#form['amount'] > 1000")
  const [startForm, setStartForm] = useState<Record<string, string>>({
    amount: '5000',
  })
  const [localNote, setLocalNote] = useState<string>()
  const [defListStatus, setDefListStatus] = useState<'ALL' | 'DRAFT' | 'PUBLISHED'>(
    'ALL'
  )
  const [defKeyword, setDefKeyword] = useState('')
  const [branches] = useState(INITIAL_BRANCHES)
  const [priority, setPriority] = useState<'P1' | 'P2' | 'P3'>('P1')
  const [slaOn, setSlaOn] = useState(true)
  const [rejectOn, setRejectOn] = useState(true)
  const [transferOn, setTransferOn] = useState(true)
  const [notices, setNotices] = useState({
    inbox: true,
    mail: true,
    webhook: true,
  })

  const definitionsQuery = useQuery({
    queryKey: ['process-definitions', defListStatus, defKeyword],
    queryFn: () =>
      definitionsApi.page({
        current: 1,
        size: 50,
        status: defListStatus === 'ALL' ? undefined : defListStatus,
        keyword: defKeyword.trim() || undefined,
      }),
  })
  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list(),
  })
  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentsApi.list(),
  })
  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: () => rolesApi.list(),
  })
  const defaultAssigneeId = usersQuery.data?.[0]?.id ?? ''
  const users = usersQuery.data ?? []
  const departments = departmentsQuery.data ?? []
  const roles = rolesQuery.data ?? []

  const stage = stages[selected]
  const nodeTotal = countNodes(stages)
  const definitions = definitionsQuery.data?.records ?? []
  const gatewayFormFields = useMemo(
    () => collectGatewayFormFields(stages),
    [stages]
  )
  const capabilityBadge = useMemo(() => {
    const tags: string[] = []
    if (stages.some((item) => item.kind === 'gateway')) tags.push('Gateway')
    if (stages.some((item) => item.kind === 'inclusive')) tags.push('Inclusive')
    if (stages.some((item) => item.kind === 'parallel')) tags.push('Parallel')
    if (stages.some((item) => item.assigneeType === 'MANAGER')) {
      tags.push('Manager')
    }
    return tags.length ? tags.join(' · ') : 'Serial'
  }, [stages])

  const buildDsl = () =>
    stagesToDsl({
      title,
      category,
      urgency,
      defKey,
      stages: toLinearStages(stages).map((item) => ({
        ...item,
        assigneeRef:
          item.assigneeType === 'MANAGER'
            ? item.assigneeRef || 'STARTER'
            : item.assigneeRef ||
              (item.assigneeType === 'ROLE' ? '' : defaultAssigneeId),
      })),
    })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const dsl = buildDsl()
      if (definitionId && defStatus === 'DRAFT') {
        return definitionsApi.update(definitionId, dsl)
      }
      return definitionsApi.create(dsl)
    },
    onSuccess: (detail) => {
      applyDefinition(detail)
      queryClient.invalidateQueries({ queryKey: ['process-definitions'] })
      setLocalNote(`草稿已保存：${detail.defKey}`)
    },
    onError: (error: Error) => setLocalNote(error.message),
  })

  const publishMutation = useMutation({
    mutationFn: async () => {
      const saved =
        definitionId && defStatus === 'DRAFT'
          ? await definitionsApi.update(definitionId, buildDsl())
          : await definitionsApi.create(buildDsl())
      return definitionsApi.publish(saved.id)
    },
    onSuccess: (detail) => {
      applyDefinition(detail)
      queryClient.invalidateQueries({ queryKey: ['process-definitions'] })
      setLocalNote(`已发布：${detail.defKey} v${detail.version}`)
    },
    onError: (error: Error) => setLocalNote(error.message),
  })

  const startMutation = useMutation({
    mutationFn: async () => {
      if (!defKey || defStatus !== 'PUBLISHED') {
        throw new Error('请先发布流程定义后再发起')
      }
      const form: Record<string, string | number | boolean> = {
        source: 'models-page',
        title,
      }
      for (const key of gatewayFormFields) {
        const raw = (startForm[key] ?? '').trim()
        if (raw === '') continue
        if (raw === 'true' || raw === 'false') {
          form[key] = raw === 'true'
          continue
        }
        const asNumber = Number(raw)
        form[key] = Number.isFinite(asNumber) ? asNumber : raw
      }
      return instancesApi.start({
        defKey,
        formJson: JSON.stringify(form),
      })
    },
    onSuccess: (detail) => {
      queryClient.invalidateQueries({ queryKey: ['process-tasks'] })
      queryClient.invalidateQueries({ queryKey: ['process-instances'] })
      setLocalNote(`已发起实例 ${detail.bizNo}`)
    },
    onError: (error: Error) => setLocalNote(error.message),
  })

  function applyDefinition(detail: FlowDefinitionDetail) {
    const next = fromDetail(detail)
    setDefinitionId(detail.id)
    setDefKey(detail.defKey)
    setDefStatus(detail.status)
    setTitle(next.title)
    setCategory((next.category as (typeof CATEGORIES)[number]) || 'IT权限')
    setUrgency((next.urgency as (typeof URGENCY)[number]) || '常规')
    setStages(next.stages)
    setSelected(0)
  }

  async function loadDefinition(item: FlowDefinitionSummary) {
    try {
      const detail = await definitionsApi.get(item.id)
      applyDefinition(detail)
      setLocalNote(`已加载定义 ${detail.defKey}（${detail.status}）`)
    } catch (error) {
      setLocalNote(error instanceof Error ? error.message : '加载失败')
    }
  }

  function newDraft() {
    setDefinitionId(undefined)
    setDefKey(undefined)
    setDefStatus('DRAFT')
    setTitle('串行审批流程')
    setCategory('IT权限')
    setUrgency('常规')
    setStages(
      emptyStages(defaultAssigneeId).map((item) => ({
        ...item,
        kind: 'approve' as const,
        preset: false,
        notes: [],
      }))
    )
    setSelected(0)
    setLocalNote('已新建本地草稿，保存后写入服务器。')
  }

  function patchStage(index: number, patch: Partial<Stage>) {
    setStages((current) =>
      current.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    )
  }

  function addStage(
    label: string,
    hint: string,
    kind: Stage['kind'] = 'approve',
    insertAt?: number
  ) {
    if (
      kind !== 'approve' &&
      kind !== 'gateway' &&
      kind !== 'parallel' &&
      kind !== 'inclusive' &&
      kind !== 'service'
    ) {
      setLocalNote(
        kind === 'auto'
          ? '请从节点库选择「自动化服务接口」插入 Webhook 节点。'
          : '抄送请在待办办理时操作；画布抄送节点后续再接入。'
      )
      return
    }
    const at = insertAt ?? Math.min(selected + 1, stages.length)
    if (kind === 'gateway') {
      if (stages.some((item) => item.kind === 'gateway')) {
        setLocalNote('画布已有互斥网关，当前版本仅支持一个。')
        return
      }
      const gw: Stage = {
        ...amountGatewayStage(defaultAssigneeId),
        kind: 'gateway',
        preset: false,
        notes: [],
      }
      setStages((current) => {
        const next = [...current]
        next.splice(at, 0, gw)
        return next
      })
      setSelected(at)
      setLocalNote('已插入金额互斥网关，可在其后继续追加终审等审批阶段。')
      return
    }
    if (kind === 'parallel') {
      if (stages.some((item) => item.kind === 'parallel')) {
        setLocalNote('画布已有并行任务组，当前版本仅支持一个。')
        return
      }
      const group: Stage = {
        ...parallelGroupStage(defaultAssigneeId),
        kind: 'parallel',
        preset: false,
        notes: [],
      }
      setStages((current) => {
        const next = [...current]
        next.splice(at, 0, group)
        return next
      })
      setSelected(at)
      setLocalNote('已插入并行任务组，各分支办结后汇合推进。')
      return
    }
    if (kind === 'service') {
      const svc: Stage = {
        ...serviceWebhookStage(),
        title: label || '服务回调',
        nodeName: label || '服务回调',
        body: hint || '同步调用外部 Webhook，失败则整段回滚',
        kind: 'service',
        preset: false,
        notes: [],
      }
      setStages((current) => {
        const next = [...current]
        next.splice(at, 0, svc)
        return next
      })
      setSelected(at)
      setLocalNote('已插入服务节点：填写 Webhook 地址后保存发布即可生效。')
      return
    }
    if (kind === 'inclusive') {
      if (stages.some((item) => item.kind === 'inclusive')) {
        setLocalNote('画布已有包含网关，当前版本仅支持一个。')
        return
      }
      const group: Stage = {
        ...inclusiveGatewayStage(defaultAssigneeId),
        kind: 'inclusive',
        preset: false,
        notes: [],
      }
      setStages((current) => {
        const next = [...current]
        next.splice(at, 0, group)
        return next
      })
      setSelected(at)
      setStartForm((current) => ({
        ...current,
        needLegal: current.needLegal ?? 'true',
        needFinance: current.needFinance ?? 'true',
      }))
      setLocalNote('已插入包含网关：命中多条条件会同时派发，全部办结后汇合。')
      return
    }
    const index = stages.length + 1
    const next: Stage = {
      id: nextId('s'),
      title: label,
      kind: 'approve',
      preset: false,
      nodeName: label,
      nodeCode: `approve_${index}`,
      notes: [],
      body: hint,
      assigneeType: 'USER',
      assigneeRef: defaultAssigneeId,
      slaHours: 24,
      approveMode: 'SINGLE',
    }
    setStages((current) => {
      const copy = [...current]
      copy.splice(at, 0, next)
      return copy
    })
    setSelected(at)
    setLocalNote('已追加审批阶段，保存草稿后生效。')
  }

  function appendNode(label: string, nodeId?: string, insertAt?: number) {
    if (nodeId === 'gateway') {
      addStage(label, '互斥条件网关', 'gateway', insertAt)
      return
    }
    if (nodeId === 'service') {
      addStage(label, '同步 Webhook 回调', 'service', insertAt)
      return
    }
    if (nodeId === 'cc') {
      setLocalNote('抄送请在待办办理时操作；画布抄送节点后续再接入。')
      return
    }
    addStage(label, '从节点库追加', 'approve', insertAt)
  }

  /** 节点库点击或拖放到画布时的统一落点。 */
  function applyPaletteItem(
    group: 'structure' | 'nodes',
    item: { id: string; label: string; hint: string },
    insertAt?: number
  ) {
    if (group === 'structure') {
      if (item.id === 'parallel') {
        addStage(item.label, item.hint, 'parallel', insertAt)
        return
      }
      if (item.id === 'inclusive') {
        addStage(item.label, item.hint, 'inclusive', insertAt)
        return
      }
      if (item.id === 'branch') {
        addStage(item.label, item.hint, 'gateway', insertAt)
        return
      }
      if (item.id === 'start' || item.id === 'sub') {
        setLocalNote(
          item.id === 'start'
            ? '开始/结束由引擎隐式生成，请拖入审批或网关节点编排主路径。'
            : '子流程容器暂未接入引擎，请使用审批 / 网关 / 服务节点。'
        )
        return
      }
      addStage(item.label, item.hint, 'approve', insertAt)
      return
    }
    appendNode(item.label, item.id, insertAt)
  }

  function moveStage(index: number, dir: -1 | 1) {
    const target = index + dir
    if (target < 0 || target >= stages.length) return
    setStages((current) => {
      const next = [...current]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
    setSelected(target)
  }

  function removeStage(index: number) {
    setStages((current) => current.filter((_, idx) => idx !== index))
    setSelected((current) => {
      if (current > index) return current - 1
      if (current === index) return Math.max(0, index - 1)
      return current
    })
  }

  function resetCanvas() {
    newDraft()
  }

  const [paletteDrag, setPaletteDrag] = useState<PaletteDragData | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  )

  function onPaletteDragStart(event: DragStartEvent) {
    const data = event.active.data.current
    setPaletteDrag(isPaletteDragData(data) ? data : null)
  }

  function onPaletteDragEnd(event: DragEndEvent) {
    const data = event.active.data.current
    setPaletteDrag(null)
    if (!isPaletteDragData(data) || !event.over) return
    const overId = String(event.over.id)
    let insertAt: number | undefined
    if (overId === 'process-canvas' || overId === 'process-canvas-end') {
      insertAt = stages.length
    } else if (overId.startsWith('process-slot:')) {
      const parsed = Number(overId.slice('process-slot:'.length))
      if (Number.isFinite(parsed)) insertAt = parsed
    } else {
      return
    }
    applyPaletteItem(data.group, data, insertAt)
  }

  const statusLabel = useMemo(() => {
    if (!definitionId) return '未保存草稿'
    return `${defStatus}${defKey ? ` · ${defKey}` : ''}`
  }, [definitionId, defStatus, defKey])

  function openGatewayEditor(index: number) {
    const target = stages[index]
    setSelected(index)
    setPropTab('node')
    if (target?.kind === 'gateway' || target?.kind === 'inclusive') {
      const firstRule = (target.branches ?? []).find((b) => !b.defaultEdge)
      if (firstRule?.conditionExpr) setExpression(firstRule.conditionExpr)
      setLocalNote(
        '请在右侧属性面板编辑分支条件与默认边（后续将改为表单字段选择，无需手写表达式）。'
      )
      return
    }
    setLocalNote('请先选中或追加条件网关节点。')
  }

  function patchGatewayBranch(
    branchIndex: number,
    patch: Partial<NonNullable<Stage['branches']>[number]>
  ) {
    setStages((current) =>
      current.map((item, idx) => {
        if (
          idx !== selected ||
          (item.kind !== 'gateway' && item.kind !== 'inclusive')
        ) {
          return item
        }
        const next = [...(item.branches ?? [])]
        const currentBranch = next[branchIndex]
        if (!currentBranch) return item
        next[branchIndex] = { ...currentBranch, ...patch }
        if (patch.defaultEdge) {
          for (let i = 0; i < next.length; i++) {
            if (i !== branchIndex) {
              next[i] = { ...next[i]!, defaultEdge: false }
            }
          }
        }
        return { ...item, branches: next }
      })
    )
  }

  function patchParallelBranch(
    branchIndex: number,
    patch: Partial<NonNullable<Stage['branches']>[number]>
  ) {
    setStages((current) =>
      current.map((item, idx) => {
        if (idx !== selected || item.kind !== 'parallel') return item
        const next = [...(item.branches ?? [])]
        const currentBranch = next[branchIndex]
        if (!currentBranch) return item
        next[branchIndex] = { ...currentBranch, ...patch }
        return { ...item, branches: next }
      })
    )
  }

  function addParallelBranch() {
    setStages((current) =>
      current.map((item, idx) => {
        if (idx !== selected || item.kind !== 'parallel') return item
        const n = (item.branches?.length ?? 0) + 1
        return {
          ...item,
          branches: [
            ...(item.branches ?? []),
            {
              nodeCode: `${item.nodeCode}_b${n}`,
              nodeName: `并行分支 ${String.fromCharCode(64 + n)}`,
              assigneeType: 'USER',
              assigneeRef: defaultAssigneeId,
            },
          ],
        }
      })
    )
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onPaletteDragStart}
      onDragEnd={onPaletteDragEnd}
      onDragCancel={() => setPaletteDrag(null)}
    >
    <div className='space-y-space-md'>
      <PageHeader
        title={t('process.modelsTitle')}
        badge={
          <>
            <Badge>{capabilityBadge}</Badge>
            <Badge tone='brand'>{statusLabel}</Badge>
          </>
        }
        description={t('process.modelsSubtitle')}
        actions={
          <>
            <Button variant='outline' onClick={newDraft}>
              <MaterialIcon name='note_add' size={16} />
              新建草稿
            </Button>
            <Button
              variant='outline'
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <MaterialIcon name='bookmark' size={16} />
              存为模板
            </Button>
            {gatewayFormFields.map((field) => (
              <Input
                key={field}
                className='w-28'
                value={startForm[field] ?? ''}
                onChange={(event) =>
                  setStartForm((current) => ({
                    ...current,
                    [field]: event.target.value,
                  }))
                }
                placeholder={field}
                title={`发起表单 #form['${field}']（网关条件）`}
              />
            ))}
            <Button
              variant='outline'
              disabled={
                startMutation.isPending ||
                defStatus !== 'PUBLISHED' ||
                !defKey
              }
              onClick={() => startMutation.mutate()}
            >
              <MaterialIcon name='play_arrow' size={16} />
              发起实例
            </Button>
            <Button
              disabled={publishMutation.isPending}
              onClick={() => publishMutation.mutate()}
            >
              <MaterialIcon name='rocket_launch' size={16} />
              {t('process.publish')}
            </Button>
          </>
        }
      />
      <p className='font-label-sm text-foreground-muted-light'>
        {localNote ?? t('process.gap')}
      </p>

      <div className='grid items-start gap-space-md xl:grid-cols-12'>
        <SurfaceCard className='flex flex-col gap-space-md border border-border-light p-space-md xl:sticky xl:top-4 xl:col-span-3'>
          <div className='space-y-2 border-b border-border-light/60 pb-3'>
            <div className='flex items-center justify-between'>
              <h2 className='font-headline-sm'>流程定义</h2>
              <Button size='sm' variant='ghost' onClick={() => definitionsQuery.refetch()}>
                刷新
              </Button>
            </div>
            <div className='flex flex-wrap gap-1'>
              {(
                [
                  ['ALL', '全部'],
                  ['PUBLISHED', '已发布'],
                  ['DRAFT', '草稿'],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  size='sm'
                  variant={defListStatus === value ? 'default' : 'outline'}
                  onClick={() => setDefListStatus(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <Input
              value={defKeyword}
              onChange={(event) => setDefKeyword(event.target.value)}
              placeholder='搜索标题 / 定义键 / 分类'
              className='h-8'
            />
            <div className='max-h-48 space-y-1 overflow-y-auto'>
              {definitions.length === 0 ? (
                <p className='font-label-sm text-foreground-muted-light'>
                  {definitionsQuery.isLoading
                    ? '加载中…'
                    : '暂无定义，可新建草稿或检查筛选条件'}
                </p>
              ) : (
                definitions.map((item) => (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => loadDefinition(item)}
                    className={cn(
                      'flex w-full flex-col rounded-md border px-2 py-1.5 text-left transition-colors',
                      definitionId === item.id
                        ? 'border-primary bg-primary/5'
                        : 'border-border-light hover:bg-surface-container-low'
                    )}
                  >
                    <span className='font-body-sm font-medium'>{item.title}</span>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {item.defKey} · {item.status}
                      {item.version ? ` · v${item.version}` : ''}
                      {item.category ? ` · ${item.category}` : ''}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
          <div className='flex items-center justify-between border-b border-border-light/60 pb-2'>
            <div>
              <h2 className='font-headline-sm'>{t('process.nodeLibrary')}</h2>
              <p className='mt-0.5 font-label-sm text-foreground-muted-light'>
                拖拽到中间画布，或点击追加
              </p>
            </div>
            <MaterialIcon name='widgets' size={20} className='text-secondary' />
          </div>
          <PaletteGroup
            icon='account_tree'
            title='结构容器 (Structure)'
            group='structure'
            items={STRUCTURE}
            onPick={(item) => applyPaletteItem('structure', item)}
          />
          <PaletteGroup
            icon='tune'
            title='流程节点元素 (Nodes)'
            group='nodes'
            items={NODES}
            onPick={(item) => applyPaletteItem('nodes', item)}
          />
          <div className='flex items-center justify-between border-t border-border-light/60 pt-2 font-label-sm text-foreground-muted-light'>
            <span>
              节点上限：{nodeTotal} / 20 个
            </span>
            <button type='button' className='text-secondary' onClick={resetCanvas}>
              重置布局
            </button>
          </div>
        </SurfaceCard>

        <div className='space-y-space-md xl:col-span-6'>
          <SurfaceCard className='space-y-space-md border border-border-light p-space-md'>
            <div className='flex items-center justify-between gap-2'>
              <span className='inline-flex items-center gap-1.5 font-label-sm font-semibold text-on-surface'>
                <MaterialIcon
                  name='account_tree'
                  size={18}
                  className='text-secondary'
                />
                {t('process.flowBasics')}
              </span>
              <span className='font-label-sm text-foreground-muted-light'>
                运行时版本:{' '}
                <strong className='font-code-sm text-on-surface'>
                  v3.4-RELEASE
                </strong>
              </span>
            </div>
            <div>
              <div className='mb-1.5 flex justify-between font-label-sm'>
                <span className='font-medium text-on-surface'>
                  流程标题定义 <span className='text-status-destructive'>*</span>
                </span>
                <span className='font-code-sm text-foreground-muted-light'>
                  {title.length} / 64 字
                </span>
              </div>
              <Input
                maxLength={64}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div className='grid gap-space-md sm:grid-cols-2'>
              <Segment
                label='流程所属类别'
                value={category}
                options={CATEGORIES}
                onChange={setCategory}
              />
              <Segment
                label='工单紧急度策略'
                value={urgency}
                options={URGENCY}
                warn={urgency === '重要关注'}
                danger={urgency === '紧急阻断'}
                onChange={setUrgency}
              />
            </div>
            <div>
              <div className='mb-1.5 font-label-sm text-foreground-muted-light'>
                适用发起范围
              </div>
              <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
                {SCOPE.map((item) => {
                  const active = scope === item.id
                  return (
                    <button
                      key={item.id}
                      type='button'
                      onClick={() => setScope(item.id)}
                      className={cn(
                        'flex items-center gap-2 rounded-lg border p-2.5 text-left',
                        active
                          ? 'border-secondary/30 bg-surface-container ring-2 ring-secondary'
                          : 'border-border-light/60 bg-surface-subtle-light hover:bg-surface-container-low'
                      )}
                    >
                      <MaterialIcon
                        name={item.icon}
                        size={18}
                        className={
                          active ? 'text-secondary' : 'text-foreground-muted-light'
                        }
                      />
                      <span>
                        <span
                          className={cn(
                            'block font-body-sm',
                            active && 'font-semibold text-secondary'
                          )}
                        >
                          {item.label}
                        </span>
                        <span className='block font-label-sm text-foreground-muted-light'>
                          {item.hint}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </SurfaceCard>

          <SurfaceCard className='border border-border-light p-space-md'>
            <div className='mb-space-md flex items-center justify-between gap-2'>
              <div className='flex flex-wrap items-center gap-2'>
                <h2 className='font-headline-sm'>主流程画布</h2>
                <span className='rounded-full bg-secondary-fixed/50 px-2.5 py-0.5 font-label-sm font-medium text-secondary'>
                  {stages.length} 个大阶段 · {nodeTotal} 个流转节点
                </span>
              </div>
              <span className='inline-flex items-center gap-0.5 font-label-sm text-secondary'>
                <MaterialIcon name='account_tree' size={16} />
                DAG 拓扑树视图
              </span>
            </div>
            <CanvasDropZone>
            {stages.length === 0 ? (
              <EmptyPanel
                dense
                icon='account_tree'
                title='画布上还没有阶段'
                description='从左侧节点库拖拽节点到此处，或点击节点库卡片追加。'
                action={
                  <Button variant='outline' size='sm' onClick={resetCanvas}>
                    重置布局
                  </Button>
                }
              />
            ) : null}
            <div className='flex flex-col gap-space-md'>
              {stages.map((item, index) => (
                <div key={item.id}>
                  <StageInsertSlot index={index} active={Boolean(paletteDrag)} />
                  {index > 0 ? <StageLink /> : null}
                  <StageCard
                    stage={item}
                    index={index}
                    active={selected === index}
                    folded={Boolean(folded[item.id])}
                    onSelect={() => setSelected(index)}
                    onMove={(dir) => moveStage(index, dir)}
                    onFold={() =>
                      setFolded((current) => ({
                        ...current,
                        [item.id]: !current[item.id],
                      }))
                    }
                    onRemove={() => removeStage(index)}
                    onOpenGateway={() => openGatewayEditor(index)}
                    disableUp={index === 0}
                    disableDown={index === stages.length - 1}
                  />
                </div>
              ))}
              <CanvasEndDropZone
                dragging={Boolean(paletteDrag)}
                onClick={() =>
                  addStage(
                    '新审批阶段',
                    '点击或拖拽节点到此处创建新审批阶段',
                    'approve',
                    stages.length
                  )
                }
              />
            </div>
            </CanvasDropZone>
          </SurfaceCard>
        </div>

        <SurfaceCard className='flex flex-col gap-space-md border border-border-light p-space-md xl:sticky xl:top-4 xl:col-span-3'>
          <div className='flex rounded-lg border border-border-light/50 bg-surface-subtle-light p-1'>
            {(['node', 'global'] as const).map((item) => (
              <button
                key={item}
                type='button'
                className={cn(
                  'flex-1 rounded-md px-2 py-1.5 font-label-sm',
                  propTab === item
                    ? 'bg-surface-container-lowest font-semibold text-on-surface shadow-xs'
                    : 'text-foreground-muted-light hover:text-on-surface'
                )}
                onClick={() => setPropTab(item)}
              >
                {item === 'node' ? '当前节点属性' : '全局流程配置'}
              </button>
            ))}
          </div>
          {propTab === 'node' && stage ? (
            <div className='flex flex-col gap-space-md'>
              <label className='block'>
                <span className='mb-1.5 block font-label-sm font-medium'>
                  当前节点名称
                </span>
                <div className='relative'>
                  <Input
                    value={stage.nodeName}
                    onChange={(event) =>
                      patchStage(selected, { nodeName: event.target.value })
                    }
                    className='pr-8'
                  />
                  <button
                    type='button'
                    className='absolute top-1/2 right-2 -translate-y-1/2 text-foreground-muted-light'
                    onClick={() => patchStage(selected, { nodeName: '' })}
                  >
                    <MaterialIcon name='cancel' size={16} />
                  </button>
                </div>
              </label>
              <div className='grid grid-cols-2 gap-2'>
                <label className='block'>
                  <span className='mb-1 block font-label-sm text-foreground-muted-light'>
                    节点标识码
                  </span>
                  <Input value={stage.nodeCode} readOnly className='font-code-sm' />
                </label>
                <label className='block'>
                  <span className='mb-1 block font-label-sm text-foreground-muted-light'>
                    优先级
                  </span>
                  <Select
                    value={priority}
                    onValueChange={(value) =>
                      setPriority(value as 'P1' | 'P2' | 'P3')
                    }
                  >
                    <SelectTrigger className='w-full'>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='P1'>高 (P1)</SelectItem>
                      <SelectItem value='P2'>中 (P2)</SelectItem>
                      <SelectItem value='P3'>低 (P3)</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
              </div>
              {stage?.kind === 'service' ? (
                <div className='flex flex-col gap-space-sm border-t border-border-light/60 pt-3'>
                  <label className='block'>
                    <span className='mb-1.5 block font-label-sm font-medium'>
                      Webhook 地址
                    </span>
                    <Input
                      value={stage.webhookUrl ?? ''}
                      placeholder='https://example.com/hook'
                      onChange={(event) =>
                        patchStage(selected, {
                          webhookUrl: event.target.value,
                          body: event.target.value.trim()
                            ? `同步 Webhook: ${event.target.value.trim()}`
                            : '同步调用外部 Webhook，失败则整段回滚',
                        })
                      }
                    />
                  </label>
                  <label className='block'>
                    <span className='mb-1.5 block font-label-sm font-medium'>
                      超时（毫秒）
                    </span>
                    <Input
                      type='number'
                      min={1}
                      max={30000}
                      value={stage.webhookTimeoutMs ?? 5000}
                      onChange={(event) =>
                        patchStage(selected, {
                          webhookTimeoutMs: Number(event.target.value) || 5000,
                        })
                      }
                    />
                  </label>
                  <p className='font-label-sm text-foreground-muted-light'>
                    推进到该节点时同步 POST 表单与实例信息；非 2xx 或超时将回滚本次推进。
                  </p>
                </div>
              ) : null}
              {stage?.kind !== 'gateway' &&
              stage?.kind !== 'parallel' &&
              stage?.kind !== 'inclusive' &&
              stage?.kind !== 'service' ? (
                <>
                  <div>
                    <div className='mb-1.5 font-label-sm font-medium'>
                      办理策略
                    </div>
                    <div className='grid grid-cols-3 gap-1.5 rounded-lg border border-border-light/50 bg-surface-subtle-light p-1'>
                      {DECISIONS.map((item) => {
                        const active =
                          (stage?.approveMode ?? 'SINGLE') === item.id
                        const disabled =
                          stage?.assigneeType === 'MANAGER' && item.id !== 'SINGLE'
                        return (
                          <button
                            key={item.id}
                            type='button'
                            disabled={disabled}
                            title={
                              disabled
                                ? '部门主管仅支持单签'
                                : undefined
                            }
                            onClick={() => {
                              const patch: Partial<Stage> = {
                                approveMode: item.id,
                              }
                              if (
                                item.id === 'SINGLE' &&
                                stage?.assigneeType === 'USER' &&
                                stage.assigneeRef.includes(',')
                              ) {
                                patch.assigneeRef =
                                  stage.assigneeRef.split(/[,，\s]+/)[0] ?? ''
                              }
                              patchStage(selected, patch)
                            }}
                            className={cn(
                              'flex flex-col items-center gap-0.5 rounded px-2 py-1.5 font-label-sm',
                              active
                                ? 'border border-secondary/20 bg-surface-container-lowest text-secondary shadow-xs'
                                : 'text-foreground-muted-light hover:text-on-surface',
                              disabled && 'cursor-not-allowed opacity-40'
                            )}
                          >
                            <MaterialIcon name={item.icon} size={16} />
                            <span className='text-[12px]'>{item.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  <div className='flex flex-col gap-1.5 border-t border-border-light/60 pt-3'>
                    <span className='font-label-sm font-medium'>审批人来源</span>
                    <div className='grid grid-cols-3 gap-1.5'>
                      {ASSIGNEE_SOURCES.map((item) => {
                        const active =
                          (stage?.assigneeType ?? 'USER') === item.id
                        return (
                          <button
                            key={item.id}
                            type='button'
                            onClick={() =>
                              patchStage(selected, {
                                assigneeType: item.id,
                                assigneeRef:
                                  item.id === 'MANAGER'
                                    ? 'STARTER'
                                    : item.id === 'USER'
                                      ? defaultAssigneeId
                                      : '',
                                approveMode:
                                  item.id === 'MANAGER'
                                    ? 'SINGLE'
                                    : stage?.approveMode ?? 'SINGLE',
                              })
                            }
                            className={cn(
                              'rounded-lg border px-2 py-1.5 text-left font-label-sm',
                              active
                                ? 'border-secondary/30 bg-surface-container text-secondary'
                                : 'border-border-light/60 text-foreground-muted-light'
                            )}
                          >
                            {item.label}
                          </button>
                        )
                      })}
                    </div>
                    {stage?.assigneeType === 'MANAGER' ? (
                      <p className='rounded-lg border border-border-light/50 bg-surface-subtle-light px-2.5 py-2 font-label-sm text-foreground-muted-light'>
                        运行时按发起人主部门（无则首个部门）解析主管；本级未设则沿上级部门向上查找。
                      </p>
                    ) : stage?.assigneeType === 'ROLE' ? (
                      <RoleAssigneePicker
                        roles={roles}
                        value={stage.assigneeRef}
                        onChange={(roleCode) =>
                          patchStage(selected, {
                            assigneeType: 'ROLE',
                            assigneeRef: roleCode,
                          })
                        }
                      />
                    ) : (
                      <UserAssigneePicker
                        users={users}
                        departments={departments}
                        value={stage?.assigneeRef ?? ''}
                        multiple={
                          (stage?.approveMode ?? 'SINGLE') !== 'SINGLE'
                        }
                        placeholder={
                          (stage?.approveMode ?? 'SINGLE') === 'SINGLE'
                            ? '选择审批人'
                            : '多选会签/或签成员'
                        }
                        onChange={(next) =>
                          patchStage(selected, {
                            assigneeType: 'USER',
                            assigneeRef: next,
                          })
                        }
                      />
                    )}
                    <p className='font-label-sm text-foreground-muted-light'>
                      会签/或签请多选用户或角色池；部门主管固定单签；驳回仍一票否决。
                    </p>
                  </div>
                </>
              ) : null}
              <div className='flex flex-col gap-2 border-t border-border-light/60 pt-3'>
                <span className='inline-flex items-center gap-1 font-label-sm font-medium'>
                  <MaterialIcon name='security' size={16} className='text-secondary' />
                  高阶执行策略
                </span>
                <div className='flex flex-col gap-2 rounded-lg border border-border-light/50 bg-surface-subtle-light p-2.5'>
                  <ToggleRow
                    title='SLA 超时自动催办'
                    hint='24小时未处理触发提醒'
                    checked={slaOn}
                    onChange={setSlaOn}
                  />
                  <ToggleRow
                    title='允许驳回至任意上级'
                    hint='支持直接打回发起人修改'
                    checked={rejectOn}
                    onChange={setRejectOn}
                  />
                  <ToggleRow
                    title='支持加签与转办'
                    hint='允许前加签或转给第三方'
                    checked={transferOn}
                    onChange={setTransferOn}
                  />
                </div>
              </div>
              <div>
                <div className='mb-1.5 font-label-sm text-foreground-muted-light'>
                  联动通知触达
                </div>
                {(
                  [
                    ['inbox', '站内信通知 (工作台即时触达)'],
                    ['mail', '邮件协同 (下发审批待办外链)'],
                    ['webhook', '企业微信 / 钉钉 Webhook 卡片同步'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className='mb-1.5 flex items-center gap-2 font-body-sm'
                  >
                    <input
                      type='checkbox'
                      checked={notices[key]}
                      onChange={(event) =>
                        setNotices((current) => ({
                          ...current,
                          [key]: event.target.checked,
                        }))
                      }
                      className='accent-secondary'
                    />
                    {label}
                  </label>
                ))}
              </div>
              <div className='flex flex-col gap-2'>
                <Button
                  variant='outline'
                  disabled={
                    stage?.kind !== 'gateway' && stage?.kind !== 'inclusive'
                  }
                  title={
                    stage?.kind === 'gateway' || stage?.kind === 'inclusive'
                      ? '编辑网关出边条件'
                      : '仅条件网关可编辑分支'
                  }
                  onClick={() => openGatewayEditor(selected)}
                >
                  <MaterialIcon name='alt_route' size={16} />
                  {t('process.openCondition')}
                </Button>
                <Button
                  variant='outline'
                  disabled={
                    stage?.kind !== 'gateway' && stage?.kind !== 'inclusive'
                  }
                  title={
                    stage?.kind === 'gateway' || stage?.kind === 'inclusive'
                      ? '本地条件模拟（不调用流程引擎；后续将改为表单字段选择）'
                      : '仅条件网关可打开模拟器'
                  }
                  onClick={() => setSimulator(true)}
                >
                  <MaterialIcon name='play_circle' size={16} />
                  {t('process.runSimulator')}
                </Button>
              </div>
              {stage?.kind === 'parallel' ? (
                <div className='space-y-3 rounded-lg border border-border-light/60 bg-surface-subtle-light p-2.5'>
                  <p className='font-label-sm text-foreground-muted-light'>
                    并行分支同时派发，全部办结后经 JOIN 汇合；任一驳回则整单否决。
                  </p>
                  {(stage.branches ?? []).map((branch, bi) => (
                    <div
                      key={`${branch.nodeCode}-${bi}`}
                      className='space-y-1.5 rounded-md border border-border-light/40 bg-surface-container-lowest p-2'
                    >
                      <Input
                        value={branch.nodeName}
                        placeholder='分支名称'
                        onChange={(event) =>
                          patchParallelBranch(bi, {
                            nodeName: event.target.value,
                          })
                        }
                      />
                      <BranchAssigneeFields
                        branch={branch}
                        users={users}
                        departments={departments}
                        roles={roles}
                        onChange={(patch) => patchParallelBranch(bi, patch)}
                      />
                    </div>
                  ))}
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={addParallelBranch}
                  >
                    <MaterialIcon name='add' size={14} />
                    追加并行分支
                  </Button>
                </div>
              ) : null}
              {stage?.kind === 'gateway' || stage?.kind === 'inclusive' ? (
                <div className='space-y-3 rounded-lg border border-border-light/60 bg-surface-subtle-light p-2.5'>
                  <p className='font-label-sm text-foreground-muted-light'>
                    {stage.kind === 'inclusive'
                      ? '包含分支可同时命中，全部办结后汇合 · 条件 '
                      : '互斥分支 · 条件使用 '}
                    <code className='font-code-sm'>{`#form['amount']`}</code>
                  </p>
                  {(stage.branches ?? []).map((branch, bi) => (
                    <div
                      key={`${branch.nodeCode}-${bi}`}
                      className='space-y-1.5 rounded-md border border-border-light/40 bg-surface-container-lowest p-2'
                    >
                      <Input
                        value={branch.nodeName}
                        placeholder='分支名称'
                        onChange={(event) =>
                          patchGatewayBranch(bi, {
                            nodeName: event.target.value,
                          })
                        }
                      />
                      <label className='flex items-center gap-2 font-label-sm'>
                        <input
                          type='radio'
                          name={`gw-default-${stage.id}`}
                          checked={Boolean(branch.defaultEdge)}
                          onChange={() =>
                            patchGatewayBranch(bi, {
                              defaultEdge: true,
                              conditionExpr: undefined,
                            })
                          }
                          className='accent-secondary'
                        />
                        {stage.kind === 'inclusive'
                          ? '默认边（无一命中时仅走此分支）'
                          : '默认边（条件不命中时走此分支）'}
                      </label>
                      {!branch.defaultEdge ? (
                        <>
                          <Input
                            value={branch.conditionExpr ?? ''}
                            placeholder={
                              stage.kind === 'inclusive'
                                ? "#form['needLegal'] == true"
                                : "#form['amount'] > 1000"
                            }
                            onChange={(event) =>
                              patchGatewayBranch(bi, {
                                conditionExpr: event.target.value,
                                defaultEdge: false,
                              })
                            }
                          />
                          <p className='font-label-sm text-foreground-muted-light'>
                            过渡期可写表单字段条件；上线表单构建后将改为点选字段配置审批人路由。
                          </p>
                        </>
                      ) : null}
                      <BranchAssigneeFields
                        branch={branch}
                        users={users}
                        departments={departments}
                        roles={roles}
                        onChange={(patch) => patchGatewayBranch(bi, patch)}
                      />
                    </div>
                  ))}
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => {
                      if (stage.kind === 'inclusive') {
                        patchGatewayBranch(0, {
                          conditionExpr: "#form['needLegal'] == true",
                          defaultEdge: false,
                        })
                        if ((stage.branches?.length ?? 0) > 1) {
                          patchGatewayBranch(1, {
                            conditionExpr: "#form['needFinance'] == true",
                            defaultEdge: false,
                          })
                        }
                        if ((stage.branches?.length ?? 0) > 2) {
                          patchGatewayBranch(2, {
                            defaultEdge: true,
                            conditionExpr: undefined,
                          })
                        }
                        setExpression("#form['needLegal'] == true")
                        setStartForm((current) => ({
                          ...current,
                          needLegal: current.needLegal || 'true',
                          needFinance: current.needFinance || 'true',
                        }))
                        setLocalNote(
                          '已填入包含网关示例：needLegal / needFinance。'
                        )
                        return
                      }
                      patchGatewayBranch(0, {
                        conditionExpr: "#form['amount'] > 1000",
                        defaultEdge: false,
                      })
                      if ((stage.branches?.length ?? 0) > 1) {
                        patchGatewayBranch(1, {
                          defaultEdge: true,
                          conditionExpr: undefined,
                        })
                      }
                      setExpression("#form['amount'] > 1000")
                      setStartForm((current) => ({
                        ...current,
                        amount: current.amount || '5000',
                      }))
                      setLocalNote('已填入金额分流示例条件；发起时请填写 amount。')
                    }}
                  >
                    {stage.kind === 'inclusive'
                      ? '填入包含网关示例条件'
                      : '填入金额示例条件'}
                  </Button>
                </div>
              ) : null}
              <div className='flex items-center justify-between border-t border-border-light/60 pt-2'>
                <button
                  type='button'
                  className='inline-flex items-center gap-1 rounded px-2 py-1 font-label-sm text-status-destructive hover:bg-status-destructive-bg-light'
                  onClick={() => removeStage(selected)}
                >
                  <MaterialIcon name='delete' size={14} />
                  移除当前节点
                </button>
                <button
                  type='button'
                  className='font-label-sm text-foreground-muted-light hover:text-on-surface'
                  onClick={resetCanvas}
                >
                  恢复默认
                </button>
              </div>
            </div>
          ) : propTab === 'node' ? (
            <EmptyPanel
              dense
              icon='account_tree'
              title='未选中节点'
              description='从画布点选一个阶段后再编辑属性。'
            />
          ) : (
            <div className='flex flex-col gap-2 rounded-lg border border-border-light/50 bg-surface-subtle-light p-2.5'>
              <ToggleRow
                title='全流程 SLA 催办'
                hint='任一节点超时 24h 触发提醒'
                checked={slaOn}
                onChange={setSlaOn}
              />
              <ToggleRow
                title='允许驳回至任意上级'
                hint='全局默认，节点可单独关闭'
                checked={rejectOn}
                onChange={setRejectOn}
              />
              <ToggleRow
                title='支持加签与转办'
                hint='加签/转办尚未接通引擎，开关仅作产品预览'
                checked={transferOn}
                onChange={setTransferOn}
              />
              <p className='font-label-sm text-foreground-muted-light'>
                联动通知：站内信、邮件、企业微信 / 钉钉。以上开关不会写入服务器。
              </p>
            </div>
          )}
        </SurfaceCard>
      </div>

      <SimulatorDialog
        open={simulator}
        caseId={caseId}
        branches={branches}
        expression={expression}
        contextView={contextView}
        running={running}
        onCase={setCaseId}
        onView={setContextView}
        onClose={() => setSimulator(false)}
        onRun={() => {
          setRunning(true)
          window.setTimeout(() => {
            setRunning(false)
            const amount = caseId === 'A' || caseId === 'B' ? 5000 : 200
            const hit = amount > 1000
            setLocalNote(
              `本地沙箱：amount=${amount} → ${hit ? '条件分支' : '默认分支'}（未调用引擎）`
            )
          }, 500)
        }}
        onFix={() => {
          setExpression("#form['amount'] > 1000")
          setCaseId('A')
          setContextView('form')
          setLocalNote('已套用金额条件示例（本地演示）。')
        }}
        onSave={() =>
          setLocalNote('测试集只保存在本地演示中，未写入服务器。')
        }
      />
    </div>
    <DragOverlay dropAnimation={null}>
      {paletteDrag ? (
        <div className='flex w-64 items-center gap-2.5 rounded-lg border border-secondary/30 bg-surface-container-lowest p-2.5 shadow-md'>
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-headline-sm font-bold',
              paletteDrag.markClass
            )}
          >
            {paletteDrag.mark}
          </span>
          <span className='min-w-0 flex-1'>
            <span className='block font-body-sm leading-snug'>
              {paletteDrag.label}
            </span>
            <span className='block truncate font-label-sm text-foreground-muted-light'>
              拖到画布松开放入
            </span>
          </span>
        </div>
      ) : null}
    </DragOverlay>
    </DndContext>
  )
}

function BranchAssigneeFields({
  branch,
  users,
  departments,
  roles,
  onChange,
}: {
  branch: GatewayBranch
  users: Parameters<typeof UserAssigneePicker>[0]['users']
  departments: Parameters<typeof UserAssigneePicker>[0]['departments']
  roles: Parameters<typeof RoleAssigneePicker>[0]['roles']
  onChange: (patch: Partial<GatewayBranch>) => void
}) {
  const assigneeType = branch.assigneeType === 'ROLE' ? 'ROLE' : 'USER'
  return (
    <div className='space-y-1.5'>
      <div className='grid grid-cols-2 gap-1.5'>
        {(
          [
            ['USER', '指定用户'],
            ['ROLE', '角色池'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type='button'
            onClick={() =>
              onChange({
                assigneeType: id,
                assigneeRef: id === 'USER' ? branch.assigneeRef : '',
              })
            }
            className={cn(
              'rounded border px-2 py-1 text-left font-label-sm',
              assigneeType === id
                ? 'border-secondary/30 bg-surface-container text-secondary'
                : 'border-border-light/60 text-foreground-muted-light'
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {assigneeType === 'ROLE' ? (
        <RoleAssigneePicker
          roles={roles}
          value={branch.assigneeRef}
          onChange={(roleCode) =>
            onChange({ assigneeType: 'ROLE', assigneeRef: roleCode })
          }
        />
      ) : (
        <UserAssigneePicker
          users={users}
          departments={departments}
          value={branch.assigneeRef}
          placeholder='选择分支审批人'
          onChange={(next) =>
            onChange({ assigneeType: 'USER', assigneeRef: next })
          }
        />
      )}
    </div>
  )
}

function PaletteGroup<
  T extends {
    id: string
    mark: string
    markClass: string
    label: string
    hint: string
    core?: boolean
  },
>({
  icon,
  title,
  group,
  items,
  onPick,
}: {
  icon: string
  title: string
  group: 'structure' | 'nodes'
  items: readonly T[]
  onPick: (item: T) => void
}) {
  return (
    <div className='flex flex-col gap-2'>
      <div className='flex items-center gap-1 px-1 font-label-sm tracking-wider text-foreground-muted-light uppercase'>
        <MaterialIcon name={icon} size={14} />
        {title}
      </div>
      {items.map((item) => (
        <PaletteItem
          key={item.id}
          group={group}
          item={item}
          onPick={() => onPick(item)}
        />
      ))}
    </div>
  )
}

function PaletteItem<
  T extends {
    id: string
    mark: string
    markClass: string
    label: string
    hint: string
    core?: boolean
  },
>({
  group,
  item,
  onPick,
}: {
  group: 'structure' | 'nodes'
  item: T
  onPick: () => void
}) {
  const data: PaletteDragData = {
    type: 'palette',
    group,
    id: item.id,
    label: item.label,
    hint: item.hint,
    mark: item.mark,
    markClass: item.markClass,
    core: item.core,
  }
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `palette-${group}-${item.id}`,
    data,
  })

  return (
    <button
      ref={setNodeRef}
      type='button'
      onClick={onPick}
      className={cn(
        'group flex w-full cursor-grab items-center gap-2.5 rounded-lg p-2.5 text-left shadow-xs transition-all hover:translate-x-0.5 active:cursor-grabbing',
        item.core
          ? 'bg-secondary-fixed/40 ring-1 ring-secondary/20 hover:bg-secondary-fixed'
          : 'bg-surface-subtle-light hover:bg-surface-container',
        isDragging && 'opacity-40'
      )}
      {...listeners}
      {...attributes}
    >
      <span
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-headline-sm font-bold',
          item.markClass
        )}
      >
        {item.mark}
      </span>
      <span className='min-w-0 flex-1'>
        <span className='flex items-center gap-1'>
          <span className='font-body-sm leading-snug'>{item.label}</span>
          {item.core ? (
            <span className='rounded bg-secondary px-1.5 py-0.5 font-label-sm text-[10px] text-on-secondary'>
              核心
            </span>
          ) : null}
        </span>
        <span className='block truncate font-label-sm text-foreground-muted-light'>
          {item.hint}
        </span>
      </span>
      <MaterialIcon
        name='drag_indicator'
        size={18}
        className='text-outline-variant group-hover:text-secondary'
      />
    </button>
  )
}

/** 整块画布放置区：拖到空白处追加到末尾。 */
function CanvasDropZone({ children }: { children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'process-canvas' })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex flex-col gap-space-md rounded-xl p-1 transition-colors',
        isOver && 'bg-secondary-fixed/20 ring-1 ring-secondary/30'
      )}
    >
      {children}
    </div>
  )
}

/** 阶段之间的插入槽：拖到槽位插入到该索引。 */
function StageInsertSlot({
  index,
  active,
}: {
  index: number
  active: boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `process-slot:${index}` })
  if (!active && !isOver) {
    return <div ref={setNodeRef} className='h-0' />
  }
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'my-1 flex h-8 items-center justify-center rounded-lg border border-dashed transition-colors',
        isOver
          ? 'border-secondary bg-secondary-fixed/40 text-secondary'
          : 'border-border-light/80 bg-surface-container-low/50 text-foreground-muted-light'
      )}
    >
      <span className='font-label-sm'>放到此处插入</span>
    </div>
  )
}

/** 画布底部追加区：点击或拖放均可。 */
function CanvasEndDropZone({
  dragging,
  onClick,
}: {
  dragging: boolean
  onClick: () => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: 'process-canvas-end' })
  return (
    <button
      ref={setNodeRef}
      type='button'
      className={cn(
        'group flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-6 transition-colors',
        isOver || dragging
          ? 'border-secondary bg-secondary-fixed/30 text-secondary'
          : 'border-border-light bg-surface-container-low/40 text-foreground-muted-light hover:bg-surface-container-high/60 hover:text-secondary'
      )}
      onClick={onClick}
    >
      <span className='flex h-10 w-10 items-center justify-center rounded-full bg-surface-container-lowest shadow-xs transition-colors group-hover:bg-secondary group-hover:text-on-secondary'>
        <MaterialIcon name='add' size={22} />
      </span>
      <span className='font-body-md-medium text-on-surface'>
        {isOver ? '松开以追加到画布末尾' : '拖拽节点到此处，或点击追加审批阶段'}
      </span>
      <span className='font-label-sm'>
        也可拖到阶段之间的插入槽精确定位
      </span>
    </button>
  )
}

function Segment<T extends string>({
  label,
  value,
  options,
  onChange,
  warn,
  danger,
}: {
  label: string
  value: T
  options: readonly T[]
  onChange: (value: T) => void
  warn?: boolean
  danger?: boolean
}) {
  return (
    <div>
      <div className='mb-1.5 font-label-sm text-foreground-muted-light'>
        {label}
      </div>
      <div className='flex gap-1 rounded-lg border border-border-light/50 bg-surface-subtle-light p-1'>
        {options.map((item) => {
          const active = value === item
          return (
            <button
              key={item}
              type='button'
              onClick={() => onChange(item)}
              className={cn(
                'flex-1 rounded-md px-2 py-1 font-label-sm',
                active && warn && 'bg-status-warning-bg-light font-medium text-status-warning shadow-xs',
                active && danger && 'bg-status-destructive-bg-light font-medium text-status-destructive shadow-xs',
                active && !warn && !danger && 'bg-surface-container-lowest text-secondary shadow-xs',
                !active && 'text-foreground-muted-light hover:text-on-surface'
              )}
            >
              {item}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function StageLink() {
  return (
    <div className='-my-2 flex flex-col items-center select-none'>
      <div className='h-5 w-0.5 bg-secondary-fixed' />
      <MaterialIcon
        name='arrow_downward'
        size={16}
        className='-mt-1.5 text-secondary'
      />
    </div>
  )
}

/**
 * 画布上的一个大阶段。预设阶段按种类展示审批卡、XOR 双分支或 Webhook 卡；
 * 节点库追加的条目记在 notes，保持本地可写。
 */
function StageCard({
  stage,
  index,
  active,
  folded,
  disableUp,
  disableDown,
  onSelect,
  onMove,
  onFold,
  onRemove,
  onOpenGateway,
}: {
  stage: Stage
  index: number
  active: boolean
  folded: boolean
  disableUp: boolean
  disableDown: boolean
  onSelect: () => void
  onMove: (dir: -1 | 1) => void
  onFold: () => void
  onRemove: () => void
  onOpenGateway: () => void
}) {
  const order = String(index + 1).padStart(2, '0')
  return (
    <article
      className={cn(
        'flex flex-col gap-space-md rounded-xl p-space-md transition-all',
        active
          ? 'border border-secondary/20 bg-surface-container-lowest shadow-sm ring-2 ring-secondary'
          : 'border border-border-light bg-surface-container-low/40 shadow-xs hover:shadow-sm'
      )}
    >
      <div className='flex items-center justify-between gap-2 border-b border-border-light/70 pb-2'>
        <button
          type='button'
          onClick={onSelect}
          className='flex min-w-0 items-center gap-2 text-left'
        >
          <MaterialIcon
            name='drag_indicator'
            size={18}
            className='text-outline-variant'
          />
          <span
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded font-label-sm font-bold',
              active
                ? 'bg-secondary-fixed text-secondary'
                : 'bg-surface-container-high text-on-surface-variant'
            )}
          >
            {order}
          </span>
          <span className='truncate font-body-md-medium'>
            阶段 {order}：{stage.title}
          </span>
          {active ? (
            <span className='rounded bg-secondary px-1.5 py-0.5 font-label-sm text-[10px] text-on-secondary'>
              当前选中
            </span>
          ) : stage.kind === 'gateway' ? (
            <span className='inline-flex items-center gap-1 rounded bg-status-warning-bg-light px-2 py-0.5 font-label-sm text-status-warning'>
              <span className='h-1.5 w-1.5 rounded-full bg-status-warning' />
              条件排他分支路由
            </span>
          ) : stage.kind === 'inclusive' ? (
            <span className='inline-flex items-center gap-1 rounded bg-status-info-bg-light px-2 py-0.5 font-label-sm text-status-info'>
              <span className='h-1.5 w-1.5 rounded-full bg-status-info' />
              包含网关多路汇合
            </span>
          ) : stage.kind === 'parallel' ? (
            <span className='inline-flex items-center gap-1 rounded bg-surface-container-high px-2 py-0.5 font-label-sm text-on-surface'>
              <span className='h-1.5 w-1.5 rounded-full bg-on-surface' />
              并行任务组
            </span>
          ) : stage.kind === 'service' || stage.kind === 'auto' ? (
            <span className='inline-flex items-center gap-1 rounded bg-status-info-bg-light px-2 py-0.5 font-label-sm text-status-info'>
              <span className='h-1.5 w-1.5 rounded-full bg-status-info' />
              Webhook 服务节点
            </span>
          ) : null}
        </button>
        <div className='flex shrink-0 items-center'>
          <IconButton
            icon='arrow_upward'
            label='上移阶段'
            disabled={disableUp}
            onClick={() => onMove(-1)}
          />
          <IconButton
            icon='arrow_downward'
            label='下移阶段'
            disabled={disableDown}
            onClick={() => onMove(1)}
          />
          <IconButton icon='unfold_less' label='折叠收起' onClick={onFold} />
          <IconButton icon='delete' label='删除阶段' danger onClick={onRemove} />
        </div>
      </div>
      {folded ? null : (
        <>
          {stage.preset && stage.kind === 'approve' ? <ApproveBody /> : null}
          {stage.preset && stage.kind === 'gateway' ? (
            <GatewayBody onOpen={onOpenGateway} />
          ) : null}
          {stage.preset && stage.kind === 'auto' ? <AutoBody /> : null}
          {!stage.preset ? (
            <p className='font-body-sm text-on-surface-variant'>{stage.body}</p>
          ) : null}
          {stage.notes.length > 0 ? (
            <div className='flex flex-wrap gap-1.5'>
              {stage.notes.map((note, noteIndex) => (
                <span
                  key={`${note}-${noteIndex}`}
                  className='rounded-full bg-secondary-fixed px-2 py-0.5 font-label-sm text-on-secondary-fixed'
                >
                  已追加 · {note}
                </span>
              ))}
            </div>
          ) : null}
          <button
            type='button'
            onClick={
              stage.kind === 'gateway' || stage.kind === 'inclusive'
                ? onOpenGateway
                : onSelect
            }
            className='flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border-light bg-surface-container-low/60 py-2.5 font-label-sm text-foreground-muted-light hover:bg-secondary-fixed/30 hover:text-secondary'
          >
            <MaterialIcon name='add' size={16} />
            {stage.kind === 'gateway' || stage.kind === 'inclusive'
              ? '为此路由分支添加规则网关或追加条件'
              : '在此阶段内追加前置校验或加签节点'}
          </button>
        </>
      )}
    </article>
  )
}

function ApproveBody() {
  return (
    <div className='flex flex-col gap-2 rounded-lg border border-border-light/60 bg-surface-container-low p-space-sm'>
      <div className='flex flex-wrap items-center justify-between gap-2 font-label-sm'>
        <div className='flex flex-wrap items-center gap-1.5'>
          <span className='h-2 w-2 rounded-full bg-secondary' />
          <span className='font-body-md-medium text-on-surface'>
            人工审批节点: 直属主管一审
          </span>
          <span className='rounded bg-surface-container-high px-1.5 py-0.5 font-code-sm text-[11px] text-secondary'>
            TASK_LEADER_AUDIT
          </span>
        </div>
        <span className='rounded bg-status-success-bg-light px-2 py-0.5 font-label-sm text-status-success'>
          SLA: 24 小时
        </span>
      </div>
      <p className='font-body-sm leading-relaxed text-on-surface-variant'>
        工单发起后由候选人所属部门直属负责人（L1 Manager）对提权必要性进行初审，超时自动触发企微/邮件催办提醒。
      </p>
      <div className='flex items-center justify-between border-t border-border-light/50 pt-1 font-label-sm text-foreground-muted-light'>
        <span className='inline-flex items-center gap-1'>
          <MaterialIcon name='alarm' size={15} className='text-status-warning' />
          超时自动转办策略: 超时 48h 自动转办至部门分管总监
        </span>
        <span className='text-secondary'>编辑策略</span>
      </div>
    </div>
  )
}

function GatewayBody({ onOpen }: { onOpen: () => void }) {
  return (
    <div className='grid gap-space-sm md:grid-cols-2'>
      <button
        type='button'
        onClick={onOpen}
        className='flex flex-col gap-2 rounded-lg border border-border-light bg-surface-container-lowest p-3 text-left shadow-xs'
      >
        <div className='flex items-center justify-between gap-2'>
          <span className='rounded bg-status-destructive-bg-light px-2 py-0.5 font-code-sm text-[11px] font-semibold text-status-destructive'>
            分支 A: 生产 Root / sudo 提权
          </span>
          <span className='inline-flex items-center gap-0.5 font-label-sm text-status-destructive'>
            <MaterialIcon name='shield' size={14} />
            必须安全审计
          </span>
        </div>
        <div className='mt-1 flex items-center gap-2'>
          <span className='flex h-7 w-7 items-center justify-center rounded-md bg-secondary text-on-secondary'>
            <MaterialIcon name='verified_user' size={16} />
          </span>
          <span>
            <span className='block font-body-sm text-on-surface'>
              安全合规部负责人审批
            </span>
            <span className='block font-code-sm text-[10px] text-foreground-muted-light'>
              TASK_SEC_AUDIT · 角色池 SEC_AUDITOR
            </span>
          </span>
        </div>
        <div className='mt-1 flex items-center justify-between border-t border-border-light/50 pt-1.5 font-label-sm text-foreground-muted-light'>
          <span className='rounded bg-surface-subtle-light px-1.5 py-0.5 font-code-sm text-secondary'>
            {'<ProtectedGuard />'}
          </span>
          <span className='font-medium text-status-success'>受控校验</span>
        </div>
      </button>
      <button
        type='button'
        onClick={onOpen}
        className='flex flex-col gap-2 rounded-lg border border-border-light bg-surface-container-lowest p-3 text-left shadow-xs'
      >
        <div className='flex items-center justify-between gap-2'>
          <span className='rounded bg-surface-container-high px-2 py-0.5 font-code-sm text-[11px] font-semibold text-on-surface-variant'>
            分支 B: 普通只读 / 日志观察权限
          </span>
          <span className='font-label-sm text-foreground-muted-light'>
            或签通过即生效
          </span>
        </div>
        <div className='mt-1 flex items-center gap-2'>
          <span className='flex h-7 w-7 items-center justify-center rounded-md bg-surface-container-high text-on-surface'>
            <MaterialIcon name='groups' size={16} />
          </span>
          <span>
            <span className='block font-body-sm text-on-surface'>
              技术委员会集体复核
            </span>
            <span className='block font-code-sm text-[10px] text-foreground-muted-light'>
              TASK_TECH_COMMITTEE · 会签/或签
            </span>
          </span>
        </div>
        <div className='mt-1 flex items-center justify-between border-t border-border-light/50 pt-1.5 font-label-sm text-foreground-muted-light'>
          <span className='truncate'>只读字段: 《提权主机列表》</span>
          <span className='font-code-sm text-secondary'>只读保护</span>
        </div>
      </button>
    </div>
  )
}

function AutoBody() {
  return (
    <div className='grid gap-space-sm sm:grid-cols-2'>
      <div className='flex items-center gap-3 rounded-lg border border-border-light bg-surface-container-lowest p-3 shadow-xs'>
        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground'>
          <MaterialIcon name='terminal' size={18} />
        </span>
        <span className='min-w-0'>
          <span className='flex items-center gap-1.5'>
            <span className='truncate font-body-sm font-semibold'>
              堡垒机 Jumpserver API
            </span>
            <span className='rounded bg-status-success-bg-light px-1.5 py-0.5 font-code-sm text-[10px] text-status-success'>
              自动开通
            </span>
          </span>
          <span className='block truncate font-label-sm text-foreground-muted-light'>
            POST /api/v1/permissions/grant
          </span>
        </span>
      </div>
      <div className='flex items-center gap-3 rounded-lg border border-border-light bg-surface-container-lowest p-3 shadow-xs'>
        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-status-info-bg-light text-status-info'>
          <MaterialIcon name='forward_to_inbox' size={18} />
        </span>
        <span className='min-w-0'>
          <span className='flex items-center gap-1.5'>
            <span className='truncate font-body-sm font-semibold'>
              站内信与企微卡片抄送
            </span>
            <span className='rounded bg-secondary-fixed px-1.5 py-0.5 font-code-sm text-[10px] text-secondary'>
              通知发起人
            </span>
          </span>
          <span className='block truncate font-label-sm text-foreground-muted-light'>
            开通成功即刻分发凭据到期预警
          </span>
        </span>
      </div>
    </div>
  )
}

function IconButton({
  icon,
  label,
  onClick,
  disabled,
  danger,
}: {
  icon: string
  label: string
  onClick: () => void
  disabled?: boolean
  danger?: boolean
}) {
  return (
    <button
      type='button'
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light disabled:opacity-30',
        danger && 'text-status-destructive hover:bg-status-destructive-bg-light'
      )}
    >
      <MaterialIcon name={icon} size={18} />
    </button>
  )
}

function ToggleRow({
  title,
  hint,
  checked,
  onChange,
}: {
  title: string
  hint: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className='flex items-center justify-between gap-3 border-t border-border-light/40 pt-1.5 first:border-t-0 first:pt-0'>
      <span>
        <span className='block font-body-sm text-on-surface'>{title}</span>
        <span className='block font-label-sm text-foreground-muted-light'>
          {hint}
        </span>
      </span>
      <button
        type='button'
        role='switch'
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-4 w-8 shrink-0 rounded-full',
          checked ? 'bg-secondary' : 'bg-surface-container-high'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 h-3 w-3 rounded-full bg-white transition-transform',
            checked && 'translate-x-4'
          )}
        />
      </button>
    </div>
  )
}

function GatewaySheet({
  open,
  gatewayName,
  gatewayCode,
  strategy,
  branches,
  dryRun,
  onName,
  onCode,
  onStrategy,
  onBranches,
  onDryRun,
  onClose,
  onReset,
  onApply,
  onSimulate,
}: {
  open: boolean
  gatewayName: string
  gatewayCode: string
  strategy: 'first' | 'strict'
  branches: BranchRule[]
  dryRun: boolean
  onName: (value: string) => void
  onCode: (value: string) => void
  onStrategy: (value: 'first' | 'strict') => void
  onBranches: (value: BranchRule[] | ((current: BranchRule[]) => BranchRule[])) => void
  onDryRun: (value: boolean) => void
  onClose: () => void
  onReset: () => void
  onApply: () => void
  onSimulate: () => void
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      className='max-w-[520px]'
      title='分支路由网关配置'
      description='XOR Gateway · 从多个互斥分支中评估首个匹配成功的条件并继续向下流转'
      footer={
        <div className='flex w-full items-center justify-between gap-2'>
          <Button variant='outline' onClick={onSimulate}>
            <MaterialIcon name='science' size={16} className='text-secondary' />
            规则模拟测试
          </Button>
          <div className='flex gap-2'>
            <Button variant='outline' onClick={onReset}>
              重置
            </Button>
            <Button onClick={onApply}>
              <MaterialIcon name='save' size={16} />
              应用并更新网关
            </Button>
          </div>
        </div>
      }
    >
      <div className='mb-4 flex items-center gap-2'>
        <span className='flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-on-secondary shadow-sm'>
          <MaterialIcon name='alt_route' size={22} />
        </span>
        <div>
          <div className='flex items-center gap-2'>
            <span className='font-headline-sm'>XOR Gateway</span>
            <Badge>GATEWAY_SEC_ROUTER_01</Badge>
          </div>
          <p className='font-code-sm text-secondary'>引擎版本: SpEL v3.2</p>
        </div>
      </div>

      <section className='mb-5 space-y-3'>
        <h3 className='font-label-sm font-semibold tracking-wider text-foreground-muted-light uppercase'>
          1. 节点基础属性
        </h3>
        <label className='block space-y-1'>
          <span className='font-body-sm font-medium'>网关节点名称</span>
          <Input value={gatewayName} onChange={(event) => onName(event.target.value)} />
        </label>
        <div className='grid grid-cols-2 gap-3'>
          <label className='block space-y-1'>
            <span className='font-body-sm font-medium'>节点唯一编码</span>
            <Input
              value={gatewayCode}
              onChange={(event) => onCode(event.target.value)}
              className='font-code-sm'
            />
          </label>
          <label className='block space-y-1'>
            <span className='font-body-sm font-medium'>条件评估策略</span>
            <Select
              value={strategy}
              onValueChange={(value) => onStrategy(value as 'first' | 'strict')}
            >
              <SelectTrigger className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='first'>逐条首个命中 (First-Match-Wins)</SelectItem>
                <SelectItem value='strict'>全条件严格互斥检验 (Strict XOR)</SelectItem>
              </SelectContent>
            </Select>
          </label>
        </div>
      </section>

      <section className='space-y-3'>
        <div className='flex items-center justify-between gap-2'>
          <h3 className='font-label-sm font-semibold tracking-wider text-foreground-muted-light uppercase'>
            2. 分支流向与规则构建器 ({branches.length} 条路径)
          </h3>
          <button
            type='button'
            className='inline-flex items-center gap-1 font-label-sm text-secondary'
            onClick={() =>
              onBranches((current) => [
                ...current.filter((item) => item.kind !== 'default'),
                {
                  id: nextId('b'),
                  name: '新分支',
                  priority: current.filter((item) => item.kind === 'rule').length + 1,
                  target: '',
                  logic: 'and',
                  kind: 'rule',
                  rows: [newConditionRow()],
                },
                ...current.filter((item) => item.kind === 'default'),
              ])
            }
          >
            <MaterialIcon name='add_circle' size={16} />
            添加分支
          </button>
        </div>
        {branches.length === 0 ? (
          <EmptyPanel
            dense
            icon='alt_route'
            title='还没有分支规则'
            description='添加一条条件分支，或保留兜底流向。规则只在本地演示中编辑。'
          />
        ) : null}
        {branches.map((branch, index) => (
          <BranchCard
            key={branch.id}
            branch={branch}
            index={index}
            totalRules={branches.filter((item) => item.kind === 'rule').length}
            onBranches={onBranches}
          />
        ))}
      </section>

      <section className='mt-5 space-y-3'>
        <h3 className='font-label-sm font-semibold tracking-wider text-foreground-muted-light uppercase'>
          3. 高级执行策略
        </h3>
        <div className='rounded-xl bg-surface-container-low p-3'>
          <ToggleRow
            title='多分支并发评估预检 (Dry-Run Check)'
            hint='运行时在命中首条分支前，日志记录全分支匹配矩阵'
            checked={dryRun}
            onChange={onDryRun}
          />
          <div className='mt-2 flex items-center justify-between border-t border-border-light/40 pt-2'>
            <span>
              <span className='block font-body-sm'>空条件异常处理</span>
              <span className='block font-label-sm text-foreground-muted-light'>
                变量缺失时自动挂起并向运维告警中心派发事件
              </span>
            </span>
            <span className='rounded bg-status-warning-bg-light px-2 py-0.5 font-label-sm text-status-warning'>
              挂起并告警
            </span>
          </div>
        </div>
      </section>
    </Sheet>
  )
}

function BranchCard({
  branch,
  index,
  totalRules,
  onBranches,
}: {
  branch: BranchRule
  index: number
  totalRules: number
  onBranches: (value: BranchRule[] | ((current: BranchRule[]) => BranchRule[])) => void
}) {
  const dot =
    branch.kind === 'default'
      ? 'bg-status-success'
      : index === 0
        ? 'bg-status-destructive'
        : 'bg-status-info'
  return (
    <div
      className={cn(
        'space-y-3 rounded-xl p-3.5 shadow-sm',
        branch.kind === 'default'
          ? 'bg-status-success-bg-light/40'
          : 'bg-surface-container-lowest'
      )}
    >
      <div className='flex items-start justify-between gap-2'>
        <div className='flex min-w-0 flex-1 items-center gap-2'>
          {branch.kind === 'default' ? (
            <MaterialIcon name='shield' size={18} className='text-status-success' />
          ) : (
            <span className={cn('h-2 w-2 shrink-0 rounded-full', dot)} />
          )}
          <Input
            value={branch.name}
            onChange={(event) =>
              onBranches((current) =>
                current.map((item) =>
                  item.id === branch.id ? { ...item, name: event.target.value } : item
                )
              )
            }
          />
        </div>
        <div className='flex items-center gap-1'>
          <span
            className={cn(
              'rounded px-2 py-0.5 font-code-sm text-[11px] font-medium',
              branch.kind === 'default'
                ? 'bg-status-success text-white'
                : index === 0
                  ? 'bg-status-destructive-bg-light text-status-destructive'
                  : 'bg-status-info-bg-light text-status-info'
            )}
          >
            {branch.kind === 'default' ? '默认生效' : `优先级 ${branch.priority}`}
          </span>
          {branch.kind === 'rule' ? (
            <>
              <IconButton
                icon='arrow_upward'
                label='上移'
                disabled={index === 0}
                onClick={() =>
                  onBranches((current) => swapBranch(current, index, -1))
                }
              />
              <IconButton
                icon='arrow_downward'
                label='下移'
                disabled={index >= totalRules - 1}
                onClick={() =>
                  onBranches((current) => swapBranch(current, index, 1))
                }
              />
              <IconButton
                icon='delete'
                label='删除分支'
                danger
                onClick={() =>
                  onBranches((current) =>
                    current
                      .filter((item) => item.id !== branch.id)
                      .map((item, order) => ({ ...item, priority: order + 1 }))
                  )
                }
              />
            </>
          ) : null}
        </div>
      </div>
      <div className='flex items-center gap-2 font-body-sm'>
        <span className='shrink-0 text-foreground-muted-light'>流向目标:</span>
        <Input
          value={branch.target}
          placeholder='流向目标'
          onChange={(event) =>
            onBranches((current) =>
              current.map((item) =>
                item.id === branch.id ? { ...item, target: event.target.value } : item
              )
            )
          }
        />
      </div>
      {branch.kind === 'default' ? (
        <p className='font-body-sm text-foreground-muted-light'>
          当上述所有分支条件均未匹配命中时，流程将自动沿此兜底路径流转，防止工单死锁停滞。此配置仅在本地演示中生效。
        </p>
      ) : (
        <>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='font-label-sm text-foreground-muted-light'>条件逻辑:</span>
            <div className='inline-flex rounded-lg bg-surface-container-high p-0.5'>
              <Chip
                active={branch.logic === 'and'}
                onClick={() =>
                  onBranches((current) =>
                    current.map((item) =>
                      item.id === branch.id ? { ...item, logic: 'and' } : item
                    )
                  )
                }
              >
                满足所有条件 (AND)
              </Chip>
              <Chip
                active={branch.logic === 'or'}
                onClick={() =>
                  onBranches((current) =>
                    current.map((item) =>
                      item.id === branch.id ? { ...item, logic: 'or' } : item
                    )
                  )
                }
              >
                满足任一条件 (OR)
              </Chip>
            </div>
          </div>
          {branch.rows.map((row) => (
            <div
              key={row.id}
              className='flex flex-col gap-2 rounded-lg bg-surface-container-low p-2 sm:flex-row sm:items-center'
            >
              <div className='min-w-0 flex-1'>
                <Select
                  value={row.field}
                  onValueChange={(value) =>
                    patchRow(onBranches, branch.id, row.id, { field: value })
                  }
                >
                  <SelectTrigger className='h-8 w-full font-code-sm'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONDITION_FIELDS.map((field) => (
                      <SelectItem key={field} value={field}>
                        {field}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className='w-full shrink-0 sm:w-[7.5rem]'>
                <Select
                  value={row.operator}
                  onValueChange={(value) =>
                    patchRow(onBranches, branch.id, row.id, { operator: value })
                  }
                >
                  <SelectTrigger className='h-8 w-full font-code-sm'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONDITION_OPS.map((op) => (
                      <SelectItem key={op.id} value={op.id}>
                        {op.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className='min-w-0 flex-1'>
                <Input
                  className='h-8 w-full font-code-sm'
                  value={row.value}
                  onChange={(event) =>
                    patchRow(onBranches, branch.id, row.id, {
                      value: event.target.value,
                    })
                  }
                />
              </div>
              <button
                type='button'
                className='inline-flex size-8 shrink-0 items-center justify-center self-end rounded-md text-foreground-muted-light hover:bg-surface-container hover:text-status-destructive sm:self-center'
                onClick={() =>
                  onBranches((current) =>
                    current.map((item) =>
                      item.id === branch.id
                        ? {
                            ...item,
                            rows: item.rows.filter((entry) => entry.id !== row.id),
                          }
                        : item
                    )
                  )
                }
              >
                <MaterialIcon name='delete' size={16} />
              </button>
            </div>
          ))}
          <Button
            variant='outline'
            size='sm'
            onClick={() =>
              onBranches((current) =>
                current.map((item) =>
                  item.id === branch.id
                    ? { ...item, rows: [...item.rows, newConditionRow()] }
                    : item
                )
              )
            }
          >
            <MaterialIcon name='add_circle' size={16} />
            添加条件行
          </Button>
          <div className='flex flex-col gap-1.5 rounded-lg bg-primary-container p-2.5 text-on-primary-container'>
            <div className='flex items-center justify-between font-code-sm text-[11px]'>
              <span className='tracking-wider uppercase'>SpEL 语法输出</span>
              <span className='inline-flex items-center gap-1 font-medium text-status-success'>
                <MaterialIcon name='check_circle' size={14} />
                语法校验通过
              </span>
            </div>
            <pre className='overflow-auto font-code-sm text-[12px] leading-relaxed break-all text-white'>
              {`\${${branchExpression(branch)}}`}
            </pre>
          </div>
        </>
      )}
    </div>
  )
}

function swapBranch(current: BranchRule[], index: number, dir: -1 | 1) {
  const next = [...current]
  const target = index + dir
  const swap = next[target]
  if (!swap || swap.kind === 'default' || next[index]?.kind === 'default') {
    return current
  }
  next[target] = next[index]
  next[index] = swap
  return next.map((item, order) => ({ ...item, priority: order + 1 }))
}

function patchRow(
  onBranches: (value: BranchRule[] | ((current: BranchRule[]) => BranchRule[])) => void,
  branchId: string,
  rowId: string,
  patch: Partial<ConditionRow>
) {
  onBranches((current) =>
    current.map((item) =>
      item.id === branchId
        ? {
            ...item,
            rows: item.rows.map((entry) =>
              entry.id === rowId ? { ...entry, ...patch } : entry
            ),
          }
        : item
    )
  )
}

/**
 * 规则模拟弹层。用例 D 展示 EVALUATION_FAILED 诊断；
 * A/B/C 展示命中分支与短路跳过，全部在本地沙箱计算。
 */
function SimulatorDialog({
  open,
  caseId,
  branches,
  expression,
  contextView,
  running,
  onCase,
  onView,
  onClose,
  onRun,
  onFix,
  onSave,
}: {
  open: boolean
  caseId: CaseId
  branches: BranchRule[]
  expression: string
  contextView: 'form' | 'json'
  running: boolean
  onCase: (id: CaseId) => void
  onView: (view: 'form' | 'json') => void
  onClose: () => void
  onRun: () => void
  onFix: () => void
  onSave: () => void
}) {
  const current = CASES.find((item) => item.id === caseId) ?? CASES[0]
  const hitIndex = branches.findIndex((item) => item.name === current.hit)
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title='条件分支规则模拟测试'
      className='max-w-6xl'
      bodyClassName='bg-surface-container-low p-0'
      footerClassName='justify-between'
      header={
        <div className='min-w-0'>
          <div className='flex flex-wrap items-center gap-2'>
            <h2 className='font-headline-sm text-foreground-light'>
              条件分支规则模拟测试
            </h2>
            {current.ok ? (
              <>
                <span className='rounded-full bg-secondary-fixed px-2 py-0.5 font-code-sm text-on-secondary-fixed'>
                  SpEL v3.2
                </span>
                <span className='rounded-full bg-surface-container-high px-2 py-0.5 font-code-sm'>
                  GATEWAY_SECURITY_CHECK
                </span>
              </>
            ) : (
              <>
                <span className='rounded-full bg-status-destructive-bg-light px-2 py-0.5 font-code-sm text-status-destructive'>
                  SpEL v3.2 解析异常
                </span>
                <span className='rounded-full bg-status-warning-bg-light px-2 py-0.5 font-code-sm text-status-warning'>
                  EVALUATION_FAILED 评估失败
                </span>
                <span className='font-code-sm text-foreground-muted-light'>
                  NODE_ID: COND_GATEWAY_09X
                </span>
              </>
            )}
          </div>
          <p className='mt-1 font-body-sm text-foreground-muted-light'>
            {current.ok
              ? '通过输入模拟表单上下文变量，实时检验条件分支规则的命中逻辑与拓扑流向，避免线上生产流程产生死锁或错流。'
              : '检测到分支逻辑表达式存在语法错误及变量运行时类型不匹配，无法完成拓扑分支判定，已阻断流程发布与拓扑流向预测。'}
          </p>
        </div>
      }
      footer={
        <>
          <div className='flex gap-2'>
            <Button variant='ghost' disabled title='导出需流程接口，当前仅展示'>
              <MaterialIcon name='download' size={16} />
              导出测试报告
            </Button>
            <Button variant='ghost' onClick={onSave}>
              <MaterialIcon name='bookmark_add' size={16} />
              保存为测试集
            </Button>
          </div>
          <div className='flex gap-2'>
            <Button variant='outline' onClick={onClose}>
              取消
            </Button>
            <Button onClick={onRun} disabled={running}>
              <MaterialIcon name={running ? 'refresh' : 'play_circle'} size={16} />
              {running ? '正在执行 SpEL 运算...' : '重新执行模拟 (Run)'}
            </Button>
          </div>
        </>
      }
    >
      <div className='flex flex-wrap items-center justify-between gap-2 border-b border-border-light bg-surface-container-lowest px-5 py-3'>
        <div className='flex flex-wrap items-center gap-1 rounded-lg bg-surface-container-low p-1'>
          {CASES.map((item) => (
            <button
              key={item.id}
              type='button'
              onClick={() => onCase(item.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-label-sm',
                caseId === item.id
                  ? 'bg-surface-container-lowest font-medium shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface',
                caseId === item.id && !item.ok && 'text-status-destructive'
              )}
            >
              {!item.ok ? <MaterialIcon name='error' size={14} /> : null}
              {item.label}
              {item.ok ? (
                <span className='h-1.5 w-1.5 rounded-full bg-status-success' />
              ) : null}
            </button>
          ))}
        </div>
        <div className='flex items-center gap-2 font-code-sm text-foreground-muted-light'>
          <span className='inline-flex items-center gap-1'>
            <MaterialIcon name='memory' size={14} className='text-secondary' />
            引擎耗时: {current.elapsed}
          </span>
          <span>沙箱环境隔离: ON</span>
        </div>
      </div>
      <div className='grid lg:grid-cols-12'>
        <div className='flex flex-col gap-4 bg-surface-container-lowest p-5 lg:col-span-5'>
          <div className='flex items-center justify-between gap-2'>
            <h3 className='inline-flex items-center gap-2 font-headline-sm'>
              <MaterialIcon name='data_object' size={18} />
              模拟上下文数据 (Mock Context)
            </h3>
            <div className='flex rounded-lg bg-surface-subtle-light p-0.5'>
              {(['form', 'json'] as const).map((view) => (
                <button
                  key={view}
                  type='button'
                  onClick={() => onView(view)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-label-sm',
                    contextView === view
                      ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                      : 'text-foreground-muted-light'
                  )}
                >
                  {view === 'form' ? '表单输入' : 'JSON 源码'}
                </button>
              ))}
            </div>
          </div>
          <p className='font-body-sm text-foreground-muted-light'>
            注入至流程表达式运行时的表单上下文参数，支持模拟不同人员职级、环境隔离标识与审批特权载荷。
          </p>
          {current.ok && contextView === 'form' ? (
            <MockForm current={current} />
          ) : current.ok ? (
            <pre className='overflow-auto rounded-xl bg-surface-container-low p-3 font-code-sm'>
              {JSON.stringify(
                {
                  'apply.privilege_type': current.privilege,
                  'apply.server_env': current.env,
                  'apply.applicant_level': current.level,
                  'apply.reason': current.reason,
                },
                null,
                2
              )}
            </pre>
          ) : (
            <FailurePayload />
          )}
          <div className='flex items-center justify-between pt-2'>
            <span className='font-label-sm text-foreground-muted-light'>
              当前表达式：{expression || '（空）'}
            </span>
            <span className='font-label-sm text-foreground-muted-light'>
              5 个变量已注册
            </span>
          </div>
        </div>
        <div className='flex flex-col gap-3 p-5 lg:col-span-7'>
          {current.ok ? (
            <SuccessTrace
              branches={branches}
              hitIndex={hitIndex}
              elapsed={current.elapsed}
              hitName={current.hit}
            />
          ) : (
            <FailureTrace branches={branches} onFix={onFix} />
          )}
        </div>
      </div>
    </Dialog>
  )
}

function MockForm({
  current,
}: {
  current: (typeof CASES)[number]
}) {
  return (
    <div className='flex flex-col gap-3'>
      <FieldLine label='apply.privilege_type' type='String' value={current.privilege} />
      <div>
        <div className='mb-1 flex justify-between font-label-sm'>
          <span className='font-code-sm'>apply.server_env</span>
          <span className='font-code-sm text-secondary'>Enum</span>
        </div>
        <div className='grid grid-cols-4 gap-1 rounded-lg bg-surface-subtle-light p-1'>
          {['PROD', 'STG', 'TEST', 'DEV'].map((env) => (
            <span
              key={env}
              className={cn(
                'rounded py-1 text-center font-code-sm text-[11px]',
                current.env === env
                  ? 'bg-secondary font-medium text-on-secondary shadow-xs'
                  : 'text-foreground-muted-light'
              )}
            >
              {env}
            </span>
          ))}
        </div>
      </div>
      <FieldLine label='apply.applicant_level' type='String' value={current.level} />
      <FieldLine label='apply.reason' type='Text' value={current.reason} />
    </div>
  )
}

function FieldLine({
  label,
  type,
  value,
}: {
  label: string
  type: string
  value: string
}) {
  return (
    <label className='block'>
      <span className='mb-1 flex justify-between font-label-sm'>
        <span className='font-code-sm'>{label}</span>
        <span className='font-code-sm text-secondary'>{type}</span>
      </span>
      <span className='block rounded-lg bg-surface-subtle-light px-3 py-2 font-code-sm'>
        {value}
      </span>
    </label>
  )
}

function FailurePayload() {
  return (
    <div className='flex flex-col gap-1.5 rounded-xl bg-surface-container-low p-3 font-code-sm'>
      <div className='flex items-center justify-between pb-2 font-label-sm text-foreground-muted-light'>
        <span className='inline-flex items-center gap-1.5'>
          <span className='h-2 w-2 rounded-full bg-status-destructive' />
          Payload Schema: apply.form_context
        </span>
        <span>UTF-8 • Application/JSON</span>
      </div>
      <div>{'{'}</div>
      <div className='rounded-md bg-status-destructive-bg-light/80 px-2 py-1.5'>
        <div className='flex items-center justify-between gap-2'>
          <span>
            <span className='font-medium text-secondary'>"apply.privilege_type"</span>
            : <span className='font-bold text-status-destructive'>1002</span>,
          </span>
          <span className='rounded bg-status-destructive px-1.5 py-0.5 text-[10px] font-semibold text-white'>
            TYPE_ERROR
          </span>
        </div>
        <p className='mt-1 inline-flex items-center gap-1 font-body-sm text-[11px] text-status-destructive'>
          <MaterialIcon name='warning' size={13} />
          类型不匹配：当前为 Integer，规则预期为 Enum/String 集合
        </p>
      </div>
      <div className='pl-2'>
        <span className='font-medium text-secondary'>"apply.server_env"</span>:{' '}
        <span className='font-medium text-status-success'>"PR0D"</span>,
      </div>
      <div className='rounded-md bg-status-warning-bg-light/80 px-2 py-1.5'>
        <div className='flex items-center justify-between gap-2'>
          <span>
            <span className='font-medium text-secondary'>"apply.applicant_level"</span>
            : <span className='font-bold text-status-warning'>"P7"</span>,
          </span>
          <span className='rounded bg-status-warning px-1.5 py-0.5 text-[10px] font-semibold'>
            MISMATCH
          </span>
        </div>
        <p className='mt-1 font-body-sm text-[11px] text-status-warning'>
          字段比较冲突：传入值类型为 String ("P7")，而表达式使用数值比较 (&gt; 5)
        </p>
      </div>
      <div className='pl-2'>
        <span className='font-medium text-secondary'>"apply.reason"</span>:{' '}
        <span className='text-status-success'>"双十一测试提权快速放行"</span>
      </div>
      <div>{'}'}</div>
    </div>
  )
}

function SuccessTrace({
  branches,
  hitIndex,
  elapsed,
  hitName,
}: {
  branches: BranchRule[]
  hitIndex: number
  elapsed: string
  hitName: string
}) {
  const hit = branches[hitIndex]
  return (
    <>
      <div className='flex items-start gap-3 rounded-xl bg-status-success-bg-light p-4'>
        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-status-success text-white'>
          <MaterialIcon name='check' size={20} />
        </span>
        <div className='min-w-0 flex-1'>
          <div className='flex items-center justify-between gap-2'>
            <span className='font-headline-sm'>
              命中分支 {hitIndex + 1}: {hitName}
            </span>
            <span className='rounded-full bg-status-success px-2 py-0.5 font-code-sm text-[11px] text-white'>
              SUCCESS
            </span>
          </div>
          <div className='mt-1 flex flex-wrap gap-3 font-code-sm text-[11px] text-foreground-muted-light'>
            <span>耗时: {elapsed}</span>
            <span>策略: 逐条首个命中 (First-Match-Wins)</span>
          </div>
        </div>
      </div>
      {branches.map((branch, index) => {
        const matched = index === hitIndex
        const skipped = hitIndex >= 0 && index > hitIndex
        return (
          <div
            key={branch.id}
            className={cn(
              'rounded-xl bg-surface-container-lowest p-4 shadow-sm',
              matched && 'ring-1 ring-status-success/30',
              !matched && 'opacity-75'
            )}
          >
            <div className='flex items-center justify-between gap-2'>
              <div className='flex items-center gap-2'>
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full font-code-sm text-[11px]',
                    matched
                      ? 'bg-status-success font-bold text-white'
                      : 'bg-surface-container text-foreground-muted-light'
                  )}
                >
                  {index + 1}
                </span>
                <span className='font-body-md-medium'>{branch.name}</span>
                <span className='font-code-sm text-[11px] text-foreground-muted-light'>
                  优先级: P{branch.priority}
                </span>
              </div>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-code-sm text-[11px]',
                  matched
                    ? 'bg-status-success-bg-light font-semibold text-status-success'
                    : 'bg-surface-subtle-light text-foreground-muted-light'
                )}
              >
                {matched
                  ? 'MATCHED 命中'
                  : skipped
                    ? 'SKIPPED 跳过评估'
                    : branch.kind === 'default'
                      ? '未触发'
                      : 'MISS 未命中'}
              </span>
            </div>
            {matched && hit ? (
              <div className='mt-2 space-y-1.5 rounded-lg bg-surface-subtle-light p-2 font-code-sm text-[12px]'>
                {branch.rows.map((row) => (
                  <div key={row.id} className='flex items-center justify-between gap-2'>
                    <span className='truncate text-secondary'>{rowExpression(row)}</span>
                    <span className='font-bold text-status-success'>true</span>
                  </div>
                ))}
                <div className='flex items-center justify-between pt-1 text-[11px] text-foreground-muted-light'>
                  <span>
                    逻辑判定式: {branch.logic === 'and' ? 'AND' : 'OR'}
                  </span>
                  <span className='font-semibold text-status-success'>
                    EVAL_RESULT = TRUE
                  </span>
                </div>
                <div className='inline-flex items-center gap-1 font-body-sm text-on-surface-variant'>
                  <MaterialIcon name='arrow_forward' size={16} className='text-secondary' />
                  目标拓扑流向:
                  <span className='rounded bg-secondary-fixed/40 px-1.5 py-0.5 font-code-sm text-secondary'>
                    {branch.target}
                  </span>
                </div>
              </div>
            ) : (
              <p className='mt-1 font-body-sm text-foreground-muted-light'>
                {skipped
                  ? '因排他网关高优先级分支已命中，根据执行短路策略，此分支不参与求值计算。'
                  : '未满足当前上下文，分支不生效。'}
              </p>
            )}
          </div>
        )
      })}
    </>
  )
}

function FailureTrace({
  branches,
  onFix,
}: {
  branches: BranchRule[]
  onFix: () => void
}) {
  return (
    <>
      <div className='flex flex-col gap-3 rounded-xl bg-status-destructive-bg-light p-4'>
        <div className='flex items-start justify-between gap-2'>
          <div className='flex items-center gap-2'>
            <MaterialIcon name='error' size={22} filled className='text-status-destructive' />
            <span className='font-headline-sm'>
              规则评估失败：发现 1 处语法错误，1 处类型推断冲突
            </span>
          </div>
          <span className='rounded bg-status-destructive px-2 py-0.5 font-code-sm font-medium text-white'>
            FAIL_CRITICAL
          </span>
        </div>
        <div className='grid gap-2 sm:grid-cols-3'>
          <Diag label='错误类型' value='SYNTAX_ERROR & MISMATCH' hot />
          <Diag label='执行中断耗时' value='0.4ms (解析阶段中断)' />
          <Diag label='拓扑流向影响' value='未命中任何合法分支 (DAG Blocked)' hot />
        </div>
      </div>
      <div className='flex flex-col gap-2 rounded-xl bg-surface-container-lowest p-4 shadow-xs'>
        <div className='flex items-center justify-between'>
          <span className='inline-flex items-center gap-2 font-headline-sm'>
            <MaterialIcon name='code_off' size={18} className='text-status-destructive' />
            语法错误 (Syntax Error at Line 1, Col 28)
          </span>
          <span className='font-code-sm text-foreground-muted-light'>
            SpelParseException
          </span>
        </div>
        <div className='rounded-lg bg-surface-container-low p-3 font-code-sm'>
          <div className='text-on-surface'>
            apply.privilege_type in ['ROOT', 'SUDO'
          </div>
          <div className='font-bold tracking-widest text-status-destructive'>
            ^^^^
          </div>
          <p className='text-[11px] text-status-destructive'>
            语法解析器在位置 32 遇到意外字符/缺少闭合符号 ']'
          </p>
        </div>
        <div className='flex items-center justify-between gap-3 rounded-lg bg-surface-container p-3'>
          <div className='flex items-start gap-2'>
            <MaterialIcon name='auto_fix_high' size={18} filled className='text-secondary' />
            <div>
              <div className='font-label-sm font-medium'>一键智能修复建议 (Quick Fix)</div>
              <p className='mt-0.5 font-body-sm text-foreground-muted-light'>
                补全右括号并将条件闭合为：
                <code className='mx-1 rounded bg-surface-container-lowest px-1.5 py-0.5 font-code-sm text-secondary'>
                  apply.privilege_type in ['ROOT', 'SUDO']
                </code>
              </p>
            </div>
          </div>
          <Button size='sm' onClick={onFix}>
            <MaterialIcon name='check' size={15} />
            应用修复 (Apply Fix)
          </Button>
        </div>
      </div>
      <div className='rounded-xl bg-surface-container-lowest p-4 shadow-xs'>
        <div className='mb-2 flex items-center justify-between'>
          <span className='inline-flex items-center gap-2 font-headline-sm'>
            <MaterialIcon name='compare_arrows' size={18} className='text-status-warning' />
            运行时类型评估异常 (Type Evaluation Conflict)
          </span>
          <span className='rounded bg-status-warning-bg-light px-1.5 py-0.5 font-code-sm text-status-warning'>
            EL1004E
          </span>
        </div>
        <p className='rounded-lg bg-surface-container-low p-2.5 font-code-sm text-[12px] break-all text-status-destructive'>
          org.springframework.expression.spel.SpelEvaluationException: EL1004E:
          Type cannot be compared - Expression 'apply.applicant_level &gt; 5'
          cannot compare java.lang.String to java.lang.Integer
        </p>
      </div>
      <div className='rounded-xl bg-surface-container-lowest p-4 shadow-xs'>
        <div className='mb-2 font-label-sm tracking-wider text-foreground-muted-light uppercase'>
          当前条件网关全部下游分支判定结果
        </div>
        <div className='flex flex-col gap-2'>
          {branches.map((branch, index) => (
            <div
              key={branch.id}
              className={cn(
                'flex items-center justify-between gap-2 rounded-lg p-2 font-body-sm',
                index === 0
                  ? 'bg-status-destructive-bg-light/60'
                  : 'bg-surface-container-low'
              )}
            >
              <span className='inline-flex items-center gap-2'>
                <MaterialIcon
                  name={index === 0 ? 'cancel' : 'error'}
                  size={16}
                  className={
                    index === 0 ? 'text-status-destructive' : 'text-status-warning'
                  }
                />
                {branch.name}
              </span>
              <span className='font-code-sm text-[11px] text-foreground-muted-light'>
                {index === 0
                  ? 'PARSE_ERROR 解析失败'
                  : branch.kind === 'default'
                    ? 'SUPPRESSED 兜底被抑制'
                    : 'SKIPPED 因前置依赖解析失败跳过'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

function Diag({
  label,
  value,
  hot,
}: {
  label: string
  value: string
  hot?: boolean
}) {
  return (
    <div className='rounded-lg bg-surface-container-lowest/80 p-2.5'>
      <span className='block font-label-sm text-[11px] tracking-wider text-foreground-muted-light uppercase'>
        {label}
      </span>
      <span
        className={cn(
          'mt-0.5 block font-code-sm font-semibold',
          hot ? 'text-status-destructive' : 'text-on-surface'
        )}
      >
        {value}
      </span>
    </div>
  )
}

function Chip({
  active,
  onClick,
  children,
  className,
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className={cn(
        'inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-0.5 font-label-sm',
        active
          ? 'bg-surface-container-lowest font-medium text-on-surface shadow-xs'
          : 'text-on-surface-variant hover:text-on-surface',
        className
      )}
    >
      {children}
    </button>
  )
}
