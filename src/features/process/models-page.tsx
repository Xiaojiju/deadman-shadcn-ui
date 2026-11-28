import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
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
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { SurfaceCard } from '@/components/business/surface-card'

const STRUCTURE = [
  {
    id: 'start',
    icon: 'adjust',
    label: '开始/结束节点',
    hint: '发起触点与终态归档',
  },
  {
    id: 'branch',
    icon: 'device_hub',
    label: '审批分支块',
    hint: '大阶段与多路决策流',
  },
  {
    id: 'parallel',
    icon: 'call_split',
    label: '并行任务组',
    hint: '同时派发协同处理',
  },
  {
    id: 'sub',
    icon: 'account_tree',
    label: '子流程容器',
    hint: '嵌套调用独立流程模版',
  },
]

const NODES = [
  {
    id: 'approve',
    icon: 'how_to_reg',
    label: '人工审批卡片',
    hint: '支持单签/会签/或签',
  },
  {
    id: 'gateway',
    icon: 'alt_route',
    label: '条件路由网关',
    hint: '排他/包含条件规则分支',
  },
  {
    id: 'service',
    icon: 'webhook',
    label: '自动化服务接口',
    hint: 'Webhook / 脚本调用',
  },
  {
    id: 'cc',
    icon: 'forward_to_inbox',
    label: '抄送/站内信通知',
    hint: '多通道异步结果告知',
  },
]

const CATEGORIES = ['IT权限', '财务审批', '版本发版', '安全审计'] as const
const URGENCY = ['常规', '重要关注', '紧急阻断'] as const
const SCOPE = [
  { id: 'all', icon: 'public', label: '全员发起' },
  { id: 'dept', icon: 'domain', label: '指定部门' },
  { id: 'post', icon: 'badge', label: '指定岗位' },
  { id: 'user', icon: 'person_search', label: '特定用户' },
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
    return row.field + ' in [' + parts.join(', ') + ']'
  }
  const numeric = /^-?\d+(\.\d+)?$/.test(row.value.trim())
  const value = numeric ? row.value.trim() : JSON.stringify(row.value)
  return row.field + ' ' + row.operator + ' ' + value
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
    context: `{
  "apply.privilege_type": "ROOT",
  "apply.server_env": "PROD",
  "apply.duration_days": 90,
  "apply.applicant_level": "P7"
}`,
  },
  {
    id: 'B',
    label: '用例 B: 测试环境只读日志排查',
    ok: true,
    hit: '测试与临时只读日志权限',
    context: `{
  "apply.privilege_type": "READ",
  "apply.server_env": "TEST",
  "apply.duration_days": 7,
  "apply.applicant_level": "P5"
}`,
  },
  {
    id: 'C',
    label: '用例 C: 默认兜底分支',
    ok: true,
    hit: '兜底流向 (Default Route)',
    context: `{
  "apply.privilege_type": "GUEST",
  "apply.server_env": "DEV",
  "apply.duration_days": 3,
  "apply.applicant_level": "P4"
}`,
  },
  {
    id: 'D',
    label: '用例 D: 异常错误用例',
    ok: false,
    hit: '',
    context: `{
  "apply.privilege_type": 1002,
  "apply.server_env": "PR0D",
  "apply.applicant_level": "P7"
}`,
  },
] as const

type Stage = {
  id: string
  title: string
  kind: 'approve' | 'gateway' | 'auto'
  body: string
}

const INITIAL_STAGES: Stage[] = [
  {
    id: 's1',
    title: '阶段 01：直属主管审批阶段',
    kind: 'approve',
    body: '人工审批节点: 直属主管一审  TASK_LEADER_AUDIT  · SLA: 24 小时。超时 48h 自动转办至部门分管总监。',
  },
  {
    id: 's2',
    title: '阶段 02：安全合规与特权审核阶段',
    kind: 'gateway',
    body: '分支 A: 生产 Root / sudo 提权 → 安全合规部负责人审批。分支 B: 普通只读 / 日志观察权限 → 技术委员会或签。',
  },
  {
    id: 's3',
    title: '阶段 03：自动化系统开通与异步抄送',
    kind: 'auto',
    body: '堡垒机 Jumpserver API 自动开通，成功后站内信与企微卡片抄送发起人。',
  },
]

export function ProcessModelsPage() {
  const { t } = useTranslation()
  const [title, setTitle] = useState('入职特权权限开通审批流')
  const [category, setCategory] =
    useState<(typeof CATEGORIES)[number]>('IT权限')
  const [urgency, setUrgency] = useState<(typeof URGENCY)[number]>('重要关注')
  const [scope, setScope] = useState<(typeof SCOPE)[number]['id']>('dept')
  const [stages, setStages] = useState(INITIAL_STAGES)
  const [selected, setSelected] = useState(1)
  const [propTab, setPropTab] = useState<'node' | 'global'>('node')
  const [conditionOpen, setConditionOpen] = useState(false)
  const [simulator, setSimulator] = useState(false)
  const [caseId, setCaseId] = useState<'A' | 'B' | 'C' | 'D'>('A')
  const [expression, setExpression] = useState(
    "claim.level == 'ROOT' && env == 'PROD'"
  )
  const [localNote, setLocalNote] = useState<string>()
  const [gatewayName, setGatewayName] = useState('安全合规路由网关')
  const [gatewayCode, setGatewayCode] = useState('GATEWAY_SECURITY_CHECK')
  const [strategy, setStrategy] = useState<'first' | 'strict'>('first')
  const [branches, setBranches] = useState(INITIAL_BRANCHES)
  const current = CASES.find((item) => item.id === caseId)!
  const stage = stages[selected]

  return (
    <div className='space-y-space-md'>
      <PageHeader
        title={t('process.modelsTitle')}
        badge={
          <>
            <Badge>v3.4 Canvas</Badge>
            <DemoMark />
          </>
        }
        description='基于 DAG 拓扑执行模型与角色权限池，可视化编排多级审批分支、SLA 流转时限与自动化系统集成接口。'
        actions={
          <>
            <Button variant='outline'>
              <MaterialIcon name='visibility' size={16} />
              预览流程
            </Button>
            <Button variant='outline'>
              <MaterialIcon name='bookmark' size={16} />
              存为模板
            </Button>
            <Button
              onClick={() =>
                setLocalNote('发布操作仅在本地演示中记录，未调用后端。')
              }
            >
              <MaterialIcon name='rocket_launch' size={16} />
              {t('process.publish')}
            </Button>
          </>
        }
      />
      {localNote ? (
        <p className='font-label-sm text-foreground-muted-light'>{localNote}</p>
      ) : (
        <p className='font-label-sm text-foreground-muted-light'>
          草稿已自动保存在本地演示中
        </p>
      )}

      <div className='grid gap-space-md xl:grid-cols-[240px_minmax(0,1fr)_280px]'>
        <SurfaceCard className='p-space-md'>
          <h2 className='font-headline-sm'>{t('process.nodeLibrary')}</h2>
          <p className='mb-3 font-body-sm text-foreground-muted-light'>
            拖拽到中间画布，或点击追加
          </p>
          <p className='mb-2 font-label-sm tracking-wider text-foreground-muted-light uppercase'>
            结构容器
          </p>
          <div className='space-y-1.5'>
            {STRUCTURE.map((item) => (
              <button
                key={item.id}
                type='button'
                className='flex w-full items-start gap-2 rounded-lg border border-dashed border-border-light px-2.5 py-2 text-left hover:bg-surface-container-low'
                onClick={() =>
                  setStages((current) => [
                    ...current,
                    {
                      id: `s${current.length + 1}`,
                      title: `阶段 0${current.length + 1}：${item.label}`,
                      kind: 'approve',
                      body: item.hint,
                    },
                  ])
                }
              >
                <MaterialIcon name={item.icon} size={18} />
                <span>
                  <span className='block font-body-sm'>{item.label}</span>
                  <span className='block font-label-sm text-foreground-muted-light'>
                    {item.hint}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <p className='mt-4 mb-2 font-label-sm tracking-wider text-foreground-muted-light uppercase'>
            流程节点元素
          </p>
          <div className='space-y-1.5'>
            {NODES.map((item) => (
              <button
                key={item.id}
                type='button'
                className='flex w-full items-start gap-2 rounded-lg border border-dashed border-border-light px-2.5 py-2 text-left hover:bg-surface-container-low'
                onClick={() => {
                  if (item.id === 'gateway') setConditionOpen(true)
                  setStages((current) =>
                    current.map((stage, index) =>
                      index === selected
                        ? {
                            ...stage,
                            body: `${stage.body} · 已追加「${item.label}」`,
                          }
                        : stage
                    )
                  )
                }}
              >
                <MaterialIcon name={item.icon} size={18} />
                <span>
                  <span className='block font-body-sm'>{item.label}</span>
                  <span className='block font-label-sm text-foreground-muted-light'>
                    {item.hint}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className='mt-3 flex items-center justify-between font-label-sm text-foreground-muted-light'>
            <span>节点上限：20 个</span>
            <button
              type='button'
              className='text-secondary'
              onClick={() => setStages(INITIAL_STAGES)}
            >
              重置布局
            </button>
          </div>
        </SurfaceCard>

        <div className='space-y-space-md'>
          <SurfaceCard className='space-y-space-sm p-space-md'>
            <div className='flex items-center justify-between'>
              <h2 className='font-headline-sm'>{t('process.flowBasics')}</h2>
              <span className='font-label-sm text-foreground-muted-light'>
                运行时版本: v3.4-RELEASE
              </span>
            </div>
            <div>
              <div className='mb-1 flex justify-between font-label-sm text-foreground-muted-light'>
                <span>流程标题定义 *</span>
                <span>{title.length} / 64 字</span>
              </div>
              <Input
                maxLength={64}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div>
              <div className='mb-1 font-label-sm text-foreground-muted-light'>
                流程所属类别
              </div>
              <div className='flex flex-wrap gap-1.5'>
                {CATEGORIES.map((item) => (
                  <Chip
                    key={item}
                    active={category === item}
                    onClick={() => setCategory(item)}
                  >
                    {item}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <div className='mb-1 font-label-sm text-foreground-muted-light'>
                工单紧急度策略
              </div>
              <div className='flex flex-wrap gap-1.5'>
                {URGENCY.map((item) => (
                  <Chip
                    key={item}
                    active={urgency === item}
                    onClick={() => setUrgency(item)}
                  >
                    {item}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <div className='mb-1 font-label-sm text-foreground-muted-light'>
                适用发起范围
              </div>
              <div className='grid grid-cols-2 gap-1.5'>
                {SCOPE.map((item) => (
                  <Chip
                    key={item.id}
                    active={scope === item.id}
                    onClick={() => setScope(item.id)}
                  >
                    <MaterialIcon name={item.icon} size={14} />
                    {item.label}
                  </Chip>
                ))}
              </div>
            </div>
          </SurfaceCard>

          <SurfaceCard className='p-space-md'>
            <div className='mb-3 flex items-center justify-between'>
              <h2 className='font-headline-sm'>
                主流程画布 · {stages.length} 个大阶段
              </h2>
              <span className='inline-flex items-center gap-1 font-label-sm text-foreground-muted-light'>
                <MaterialIcon name='account_tree' size={14} />
                DAG 拓扑树视图
              </span>
            </div>
            <div className='space-y-3'>
              {stages.length === 0 ? (
                <EmptyPanel
                  dense
                  icon='account_tree'
                  title='画布上还没有阶段'
                  description='从左侧节点库追加阶段，或重置布局恢复演示流程。'
                  action={
                    <Button
                      variant='outline'
                      size='sm'
                      onClick={() => setStages(INITIAL_STAGES)}
                    >
                      重置布局
                    </Button>
                  }
                />
              ) : null}
              {stages.map((item, index) => (
                <div key={item.id}>
                  {index > 0 ? (
                    <div className='flex justify-center py-1 text-foreground-muted-light'>
                      <MaterialIcon name='arrow_downward' size={18} />
                    </div>
                  ) : null}
                  <button
                    type='button'
                    onClick={() => {
                      setSelected(index)
                      if (item.kind === 'gateway') setConditionOpen(true)
                    }}
                    className={cn(
                      'w-full rounded-xl border p-space-md text-left',
                      selected === index
                        ? 'border-secondary bg-secondary-fixed/40 ring-1 ring-secondary'
                        : 'border-border-light hover:bg-surface-container-low'
                    )}
                  >
                    <div className='flex items-start justify-between gap-2'>
                      <div className='font-body-md-medium'>
                        {String(index + 1).padStart(2, '0')} {item.title}
                      </div>
                      <div className='flex gap-1'>
                        <span className='rounded-full bg-surface-subtle-light px-2 py-0.5 font-label-sm'>
                          {item.kind === 'gateway'
                            ? '条件排他分支'
                            : item.kind === 'auto'
                              ? 'Webhook 自动化'
                              : '当前阶段'}
                        </span>
                        <span
                          role='button'
                          className='text-foreground-muted-light'
                          onClick={(event) => {
                            event.stopPropagation()
                            setStages((current) =>
                              current.filter((_, idx) => idx !== index)
                            )
                          }}
                        >
                          <MaterialIcon name='delete' size={16} />
                        </span>
                      </div>
                    </div>
                    <p className='mt-2 font-body-sm text-on-surface-variant'>
                      {item.body}
                    </p>
                  </button>
                </div>
              ))}
              <button
                type='button'
                className='w-full rounded-xl border border-dashed border-border-light px-space-md py-3 font-body-sm text-foreground-muted-light hover:bg-surface-container-low'
                onClick={() =>
                  setStages((current) => [
                    ...current,
                    {
                      id: `s${current.length + 1}`,
                      title: `阶段 0${current.length + 1}：新审批阶段`,
                      kind: 'approve',
                      body: '点击或拖拽“大阶段”到此处创建新审批阶段',
                    },
                  ])
                }
              >
                点击或拖拽“大阶段”到此处创建新审批阶段
              </button>
            </div>
          </SurfaceCard>
        </div>

        <SurfaceCard className='p-space-md'>
          <div className='mb-3 flex gap-1 rounded-lg bg-surface-subtle-light p-0.5'>
            {(['node', 'global'] as const).map((item) => (
              <button
                key={item}
                type='button'
                className={cn(
                  'flex-1 rounded-md px-2 py-1 font-label-sm',
                  propTab === item
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                    : 'text-on-surface-variant'
                )}
                onClick={() => setPropTab(item)}
              >
                {item === 'node' ? '当前节点属性' : '全局流程配置'}
              </button>
            ))}
          </div>
          {propTab === 'node' ? (
            <div className='space-y-3'>
              <label className='block'>
                <span className='mb-1 block font-label-sm text-foreground-muted-light'>
                  当前节点名称
                </span>
                <Input
                  value={stage?.title ?? ''}
                  onChange={(event) =>
                    setStages((current) =>
                      current.map((item, index) =>
                        index === selected
                          ? { ...item, title: event.target.value }
                          : item
                      )
                    )
                  }
                />
              </label>
              <div className='font-label-sm text-foreground-muted-light'>
                优先级
                <div className='mt-1 flex gap-1'>
                  {['高 (P1)', '中 (P2)', '低 (P3)'].map((item, index) => (
                    <Chip key={item} active={index === 0}>
                      {item}
                    </Chip>
                  ))}
                </div>
              </div>
              <div className='font-label-sm text-foreground-muted-light'>
                审批决策方式
                <div className='mt-1 space-y-1'>
                  {['单人审批', '全员会签', '比例或签', '依次审批'].map(
                    (item, index) => (
                      <Chip key={item} active={index === 0} className='w-full'>
                        {item}
                      </Chip>
                    )
                  )}
                </div>
              </div>
              <div className='flex flex-col gap-2'>
                <Button
                  variant='outline'
                  onClick={() => setConditionOpen(true)}
                >
                  {t('process.openCondition')}
                </Button>
                <Button variant='outline' onClick={() => setSimulator(true)}>
                  <MaterialIcon name='play_circle' size={16} />
                  {t('process.runSimulator')}
                </Button>
              </div>
            </div>
          ) : (
            <ul className='space-y-2 font-body-sm text-on-surface-variant'>
              <li>SLA 超时自动催办：24 小时未处理触发提醒</li>
              <li>允许驳回至任意上级 / 直接打回发起人</li>
              <li>支持加签与转办</li>
              <li>联动通知：站内信、邮件、企业微信 / 钉钉</li>
            </ul>
          )}
        </SurfaceCard>
      </div>

      <Sheet
        open={conditionOpen}
        onClose={() => setConditionOpen(false)}
        title='分支路由网关配置'
        description='配置排他/包含条件规则。规则仅在本地演示中编辑，不会写入服务器。'
        footer={
          <div className='flex justify-end gap-2'>
            <Button variant='outline' onClick={() => setSimulator(true)}>
              <MaterialIcon name='science' size={16} />
              规则模拟测试
            </Button>
            <Button
              onClick={() => {
                const first = branches.find((item) => item.kind === 'rule')
                if (first) setExpression(branchExpression(first))
                setLocalNote(
                  '网关规则已在本地演示中更新，未写入服务器。'
                )
                setConditionOpen(false)
              }}
            >
              <MaterialIcon name='save' size={16} />
              应用并更新网关
            </Button>
          </div>
        }
      >
        <div className='space-y-5'>
          <section className='space-y-3'>
            <h3 className='font-label-sm font-semibold uppercase tracking-wider text-foreground-muted-light'>
              1. 节点基础属性
            </h3>
            <p className='font-code-sm text-foreground-muted-light'>
              引擎版本: SpEL v3.2
            </p>
            <label className='block space-y-2'>
              <span className='font-label-sm text-foreground-muted-light'>
                网关节点名称
              </span>
              <Input
                value={gatewayName}
                onChange={(event) => setGatewayName(event.target.value)}
              />
            </label>
            <label className='block space-y-2'>
              <span className='font-label-sm text-foreground-muted-light'>
                节点唯一编码
              </span>
              <Input
                value={gatewayCode}
                onChange={(event) => setGatewayCode(event.target.value)}
              />
            </label>
            <label className='block space-y-2'>
              <span className='font-label-sm text-foreground-muted-light'>
                条件评估策略
              </span>
              <Select
                value={strategy}
                onValueChange={(value) =>
                  setStrategy(value as 'first' | 'strict')
                }
              >
                <SelectTrigger className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='first'>
                    逐条首个命中 (First-Match-Wins)
                  </SelectItem>
                  <SelectItem value='strict'>
                    全条件严格互斥检验 (Strict XOR)
                  </SelectItem>
                </SelectContent>
              </Select>
            </label>
          </section>

          <section className='space-y-3'>
            <div className='flex items-center justify-between gap-2'>
              <h3 className='font-label-sm font-semibold uppercase tracking-wider text-foreground-muted-light'>
                2. 分支流向与规则构建器 ({branches.length} 条路径)
              </h3>
              <Button
                variant='outline'
                size='sm'
                onClick={() =>
                  setBranches((current) => [
                    ...current.filter((item) => item.kind !== 'default'),
                    {
                      id: Math.random().toString(36).slice(2, 10),
                      name: '新分支',
                      priority: current.filter((item) => item.kind === 'rule')
                        .length + 1,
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
              </Button>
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
              <div
                key={branch.id}
                className='space-y-3 rounded-xl border border-border-light p-3'
              >
                <div className='flex flex-wrap items-start justify-between gap-2'>
                  <div className='flex-1 space-y-2'>
                    <Input
                      value={branch.name}
                      onChange={(event) =>
                        setBranches((current) =>
                          current.map((item) =>
                            item.id === branch.id
                              ? { ...item, name: event.target.value }
                              : item
                          )
                        )
                      }
                    />
                    <Input
                      value={branch.target}
                      placeholder='流向目标'
                      onChange={(event) =>
                        setBranches((current) =>
                          current.map((item) =>
                            item.id === branch.id
                              ? { ...item, target: event.target.value }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                  <div className='flex items-center gap-1'>
                    <span className='font-code-sm text-foreground-muted-light'>
                      {branch.kind === 'default'
                        ? '默认生效'
                        : `优先级 ${branch.priority}`}
                    </span>
                    {branch.kind === 'rule' ? (
                      <>
                        <Button
                          size='sm'
                          variant='ghost'
                          disabled={index === 0}
                          onClick={() =>
                            setBranches((current) => {
                              const next = [...current]
                              const swap = next[index - 1]
                              next[index - 1] = next[index]
                              next[index] = swap
                              return next.map((item, order) => ({
                                ...item,
                                priority: order + 1,
                              }))
                            })
                          }
                        >
                          <MaterialIcon name='arrow_upward' size={16} />
                        </Button>
                        <Button
                          size='sm'
                          variant='ghost'
                          disabled={
                            index >=
                            branches.filter((item) => item.kind === 'rule')
                              .length -
                              1
                          }
                          onClick={() =>
                            setBranches((current) => {
                              const next = [...current]
                              const swap = next[index + 1]
                              if (!swap || swap.kind === 'default') return current
                              next[index + 1] = next[index]
                              next[index] = swap
                              return next.map((item, order) => ({
                                ...item,
                                priority: order + 1,
                              }))
                            })
                          }
                        >
                          <MaterialIcon name='arrow_downward' size={16} />
                        </Button>
                        <Button
                          size='sm'
                          variant='ghost'
                          className='text-destructive'
                          onClick={() =>
                            setBranches((current) =>
                              current
                                .filter((item) => item.id !== branch.id)
                                .map((item, order) => ({
                                  ...item,
                                  priority: order + 1,
                                }))
                            )
                          }
                        >
                          <MaterialIcon name='delete' size={16} />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
                {branch.kind === 'default' ? (
                  <p className='font-body-sm text-foreground-muted-light'>
                    当上述所有分支条件均未匹配命中时，流程将自动沿此兜底路径流转。此配置仅在本地演示中生效。
                  </p>
                ) : (
                  <>
                    <div className='flex gap-2'>
                      <Chip
                        active={branch.logic === 'and'}
                        onClick={() =>
                          setBranches((current) =>
                            current.map((item) =>
                              item.id === branch.id
                                ? { ...item, logic: 'and' }
                                : item
                            )
                          )
                        }
                      >
                        满足所有条件 (AND)
                      </Chip>
                      <Chip
                        active={branch.logic === 'or'}
                        onClick={() =>
                          setBranches((current) =>
                            current.map((item) =>
                              item.id === branch.id
                                ? { ...item, logic: 'or' }
                                : item
                            )
                          )
                        }
                      >
                        满足任一条件 (OR)
                      </Chip>
                    </div>
                    {branch.rows.map((row) => (
                      <div
                        key={row.id}
                        className='grid grid-cols-[1fr_1fr_1fr_auto] gap-2'
                      >
                        <Select
                          value={row.field}
                          onValueChange={(value) =>
                            setBranches((current) =>
                              current.map((item) =>
                                item.id === branch.id
                                  ? {
                                      ...item,
                                      rows: item.rows.map((entry) =>
                                        entry.id === row.id
                                          ? { ...entry, field: value }
                                          : entry
                                      ),
                                    }
                                  : item
                              )
                            )
                          }
                        >
                          <SelectTrigger className='h-9 font-code-sm'>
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
                        <Select
                          value={row.operator}
                          onValueChange={(value) =>
                            setBranches((current) =>
                              current.map((item) =>
                                item.id === branch.id
                                  ? {
                                      ...item,
                                      rows: item.rows.map((entry) =>
                                        entry.id === row.id
                                          ? { ...entry, operator: value }
                                          : entry
                                      ),
                                    }
                                  : item
                              )
                            )
                          }
                        >
                          <SelectTrigger className='h-9 font-code-sm'>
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
                        <Input
                          className='font-code-sm'
                          value={row.value}
                          onChange={(event) =>
                            setBranches((current) =>
                              current.map((item) =>
                                item.id === branch.id
                                  ? {
                                      ...item,
                                      rows: item.rows.map((entry) =>
                                        entry.id === row.id
                                          ? {
                                              ...entry,
                                              value: event.target.value,
                                            }
                                          : entry
                                      ),
                                    }
                                  : item
                              )
                            )
                          }
                        />
                        <Button
                          size='sm'
                          variant='ghost'
                          onClick={() =>
                            setBranches((current) =>
                              current.map((item) =>
                                item.id === branch.id
                                  ? {
                                      ...item,
                                      rows: item.rows.filter(
                                        (entry) => entry.id !== row.id
                                      ),
                                    }
                                  : item
                              )
                            )
                          }
                        >
                          <MaterialIcon name='delete' size={16} />
                        </Button>
                      </div>
                    ))}
                    <Button
                      variant='outline'
                      size='sm'
                      onClick={() =>
                        setBranches((current) =>
                          current.map((item) =>
                            item.id === branch.id
                              ? {
                                  ...item,
                                  rows: [...item.rows, newConditionRow()],
                                }
                              : item
                          )
                        )
                      }
                    >
                      <MaterialIcon name='add_circle' size={16} />
                      添加条件行
                    </Button>
                    <div className='rounded-lg bg-surface-subtle-light p-3'>
                      <div className='mb-1 font-label-sm text-foreground-muted-light'>
                        SpEL 语法输出（本地预览，未提交服务器）
                      </div>
                      <pre className='overflow-auto font-code-sm'>
                        {'${' + branchExpression(branch) + '}'}
                      </pre>
                    </div>
                  </>
                )}
              </div>
            ))}
          </section>
        </div>
      </Sheet>

      <Dialog
        open={simulator}
        onClose={() => setSimulator(false)}
        title='条件分支规则模拟测试'
        description={
          current.ok
            ? 'SUCCESS · 命中结果仅在本地演示中计算'
            : 'FAIL_CRITICAL · SpEL v3.2 解析异常（演示态）'
        }
        className='max-w-5xl'
        footer={
          <>
            <Button variant='outline' onClick={() => setSimulator(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={() =>
                setCaseId((currentId) => (currentId === 'D' ? 'A' : currentId))
              }
            >
              <MaterialIcon
                name={current.ok ? 'play_circle' : 'refresh'}
                size={16}
              />
              {current.ok ? '重新执行模拟 (Run)' : '修复后重新执行 (Retry Run)'}
            </Button>
          </>
        }
      >
        <div className='grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'>
          <div className='flex flex-col gap-3'>
            <div className='flex flex-wrap gap-1.5'>
              {CASES.map((item) => (
                <Chip
                  key={item.id}
                  active={caseId === item.id}
                  onClick={() => setCaseId(item.id)}
                >
                  {item.ok ? null : <MaterialIcon name='error' size={14} />}
                  {item.label}
                </Chip>
              ))}
            </div>
            <div className='flex items-center gap-2'>
              <MaterialIcon name='data_object' size={18} />
              <h3 className='font-headline-sm'>模拟上下文数据 (Mock Context)</h3>
            </div>
            <p className='font-body-sm text-foreground-muted-light'>
              注入到流程表达式运行时的表单上下文。切换用例只改变本地沙箱，不会调用流程引擎。
            </p>
            <pre className='overflow-auto rounded-lg bg-surface-subtle-light p-3 font-code-sm'>
              {current.context}
            </pre>
            <p className='font-label-sm text-foreground-muted-light'>
              当前表达式：{expression || '（空）'} · 沙箱隔离 ON
            </p>
          </div>
          <div className='flex flex-col gap-3'>
            {current.ok ? (
              <div className='rounded-lg bg-status-success-bg-light p-3 font-body-sm text-status-success'>
                SUCCESS · 表达式可解析，命中「{current.hit}」。此结果未调用流程引擎。
              </div>
            ) : (
              <div className='rounded-lg bg-status-destructive-bg-light p-3'>
                <div className='font-body-md-medium text-status-destructive'>
                  规则评估失败：发现 1 处语法错误，1 处类型推断冲突
                </div>
                <p className='mt-1 font-body-sm text-status-destructive'>
                  FAIL_CRITICAL · apply.privilege_type 当前为 Integer
                  1002，规则预期为 Enum/String。SpEL v3.2 在解析阶段中断。此为画布错误态，未调用后端。
                </p>
              </div>
            )}
            <div>
              <div className='mb-2 font-label-sm tracking-wider text-foreground-muted-light uppercase'>
                当前条件网关全部下游分支判定结果
              </div>
              <div className='flex flex-col gap-2'>
                {branches.map((branch) => {
                  const hit = current.ok && branch.name === current.hit
                  const label = !current.ok
                    ? branch.kind === 'default'
                      ? 'SUPPRESSED 兜底被抑制'
                      : 'PARSE_ERROR / SKIPPED'
                    : hit
                      ? 'HIT 命中'
                      : branch.kind === 'default'
                        ? '未走到兜底'
                        : 'MISS 未命中'
                  return (
                    <div
                      key={branch.id}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 font-body-sm',
                        hit
                          ? 'bg-status-success-bg-light'
                          : !current.ok
                            ? 'bg-status-destructive-bg-light/70'
                            : 'bg-surface-container-low'
                      )}
                    >
                      <span>{branch.name}</span>
                      <span className='font-code-sm text-foreground-muted-light'>
                        {label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </Dialog>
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
        'inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1 font-label-sm',
        active
          ? 'bg-secondary-fixed text-on-secondary-fixed ring-1 ring-secondary'
          : 'bg-surface-subtle-light text-on-surface-variant hover:bg-surface-container-low',
        className
      )}
    >
      {children}
    </button>
  )
}
