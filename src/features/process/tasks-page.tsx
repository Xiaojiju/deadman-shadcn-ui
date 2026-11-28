import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { StatCard } from '@/components/business/stat-card'
import { SurfaceCard } from '@/components/business/surface-card'
import {
  COMMENT_TEMPLATES,
  PROCESS_DETAIL,
  PROCESS_TASKS,
  type ProcessTab,
  type ProcessTask,
} from '@/features/process/demo-data'

const TABS: {
  id: ProcessTab
  label: string
  count: (tasks: ProcessTask[]) => number
}[] = [
  { id: 'all', label: '全部', count: (tasks) => tasks.length },
  {
    id: 'todo',
    label: '待我审批',
    count: (tasks) => tasks.filter((t) => t.tab === 'todo').length,
  },
  {
    id: 'urgent',
    label: '加急审批',
    count: (tasks) => tasks.filter((t) => t.tab === 'todo' && t.urgent).length,
  },
  {
    id: 'done',
    label: '我已审批',
    count: (tasks) => tasks.filter((t) => t.tab === 'done').length,
  },
  {
    id: 'start',
    label: '我发起的',
    count: (tasks) => tasks.filter((t) => t.tab === 'start').length,
  },
  {
    id: 'cc',
    label: '抄送我的',
    count: (tasks) => tasks.filter((t) => t.tab === 'cc').length,
  },
]

export function ProcessTasksPage() {
  const { t } = useTranslation()
  const [tab, setTab] = useState<ProcessTab>('todo')
  const [query, setQuery] = useState('')
  const [tasks, setTasks] = useState(PROCESS_TASKS)
  const [selectedId, setSelectedId] = useState(PROCESS_TASKS[0]?.id)
  const [comment, setComment] = useState('')
  const [localNote, setLocalNote] = useState<string>()

  const filtered = useMemo(() => {
    return tasks.filter((task) => {
      const matchesTab =
        tab === 'all' ||
        (tab === 'urgent' ? Boolean(task.urgent) : task.tab === tab)
      const matchesQuery =
        !query ||
        `${task.id} ${task.title} ${task.applicant}`.includes(query.trim())
      return matchesTab && matchesQuery
    })
  }, [tasks, tab, query])

  const selected = tasks.find((task) => task.id === selectedId) ?? filtered[0]
  const todoCount = tasks.filter((task) => task.tab === 'todo').length
  const doneCount = tasks.filter((task) => task.tab === 'done').length
  const startCount = tasks.filter((task) => task.tab === 'start').length
  const ccCount = tasks.filter((task) => task.tab === 'cc').length
  const urgentCount = tasks.filter(
    (task) => task.tab === 'todo' && task.urgent
  ).length

  function decide(next: 'done' | 'todo') {
    if (!selected) return
    setTasks((current) =>
      current.map((task) =>
        task.id === selected.id
          ? {
              ...task,
              tab: next,
              urgent: next === 'done' ? false : task.urgent,
            }
          : task
      )
    )
    setLocalNote(
      next === 'done'
        ? '已在本地演示中记为通过，未写入服务器。'
        : '已在本地演示中记为驳回，未写入服务器。'
    )
    setComment('')
  }

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('process.tasks')}
        badge={
          <>
            <Badge>{t('process.tasksBadge')}</Badge>
            <Badge>{t('process.bpmn')}</Badge>
            <DemoMark />
          </>
        }
        description='基于分布式轻量工作流引擎构建的企业级任务调度与协同审批中心，统一工单流转与跨域权限治理。'
        status={
          <span className='font-label-sm text-foreground-muted-light'>
            {t('process.runtime')} v3.4-ACTIVE
          </span>
        }
        actions={
          <>
            <Button variant='outline' disabled title={t('common.unsupported')}>
              <MaterialIcon name='download' size={16} />
              {t('process.exportList')}
            </Button>
            <Button
              disabled={todoCount === 0}
              onClick={() => {
                setTasks((current) =>
                  current.map((task) =>
                    task.tab === 'todo'
                      ? { ...task, tab: 'done', urgent: false }
                      : task
                  )
                )
                setLocalNote('已在本地演示中批量记为通过，未写入服务器。')
              }}
            >
              <MaterialIcon name='done_all' size={16} />
              {t('process.batchApprove')}
            </Button>
          </>
        }
      />

      <div className='grid gap-space-md sm:grid-cols-2 xl:grid-cols-4'>
        <StatCard
          title={t('process.mineTodo')}
          glyph='pending_actions'
          value={todoCount}
          unit='个'
          chips={
            <span className='rounded-full bg-status-destructive-bg-light px-2 py-0.5 font-label-sm text-status-destructive'>
              红色加急 {urgentCount} 项
            </span>
          }
          meta='SLA 预览'
        />
        <StatCard
          title={t('process.mineDone')}
          glyph='task_alt'
          value={doneCount}
          unit='个'
          meta='本月已归档（演示）'
        />
        <StatCard
          title={t('process.mineStart')}
          glyph='outgoing_mail'
          value={startCount}
          unit='个'
        />
        <StatCard
          title={t('process.mineCc')}
          glyph='forward_to_inbox'
          value={ccCount}
          unit='个'
        />
      </div>

      <div className='flex flex-wrap items-center gap-2'>
        <label className='relative max-w-xs min-w-[200px] flex-1'>
          <MaterialIcon
            name='search'
            size={16}
            className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('common.search')}
            className='h-9 w-full rounded-lg border border-border-light bg-surface-container-lowest pr-3 pl-8 font-body-sm'
          />
        </label>
        {TABS.map((item) => (
          <button
            key={item.id}
            type='button'
            onClick={() => setTab(item.id)}
            className={cn(
              'rounded-lg px-2.5 py-1.5 font-body-sm',
              tab === item.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low'
            )}
          >
            {item.label} ({item.count(tasks)})
          </button>
        ))}
      </div>

      {localNote ? (
        <p className='font-label-sm text-foreground-muted-light'>{localNote}</p>
      ) : null}

      <div className='grid grid-cols-1 items-start gap-space-md lg:grid-cols-12'>
        <SurfaceCard className='p-0 lg:col-span-4'>
          <div className='flex items-center justify-between border-b border-border-light px-space-md py-2.5'>
            <span className='font-body-md-medium'>
              待办流水队列（当前 {filtered.length} 条）
            </span>
            <span className='font-label-sm text-foreground-muted-light'>
              SLA 阈值: 24h
            </span>
          </div>
          <div className='divide-y divide-border-light'>
            {filtered.length === 0 ? (
              <EmptyPanel
                dense
                icon='inbox'
                title='没有匹配的待办'
                description='换一个分类或清空搜索。队列来自本地演示数据，未连接流程引擎。'
              />
            ) : (
              filtered.map((task) => (
                <button
                  key={task.id}
                  type='button'
                  onClick={() => {
                    setSelectedId(task.id)
                    setLocalNote(undefined)
                  }}
                  className={cn(
                    'w-full p-space-md text-left hover:bg-surface-container-low',
                    selected?.id === task.id &&
                      'bg-secondary-fixed/60 ring-1 ring-secondary ring-inset'
                  )}
                >
                  <div className='flex items-center justify-between gap-2'>
                    <span className='font-code-sm text-foreground-muted-light'>
                      #{task.id}
                    </span>
                    <Badge tone={task.urgent ? 'destructive' : 'default'}>
                      {task.priority}
                    </Badge>
                  </div>
                  <div className='mt-1.5 font-body-md-medium text-on-surface'>
                    {task.title}
                  </div>
                  <p className='mt-1 font-body-sm text-foreground-muted-light'>
                    {task.applicant} · {task.org}
                  </p>
                  <p className='mt-1 flex items-center gap-1 font-label-sm text-foreground-muted-light'>
                    <MaterialIcon name='history' size={14} />
                    {task.waited}
                  </p>
                </button>
              ))
            )}
          </div>
        </SurfaceCard>

        <SurfaceCard className='p-space-md lg:col-span-8'>
          {selected ? (
            <TaskDetail
              task={selected}
              comment={comment}
              onComment={setComment}
              onApprove={() => decide('done')}
              onReject={() => decide('done')}
            />
          ) : (
            <EmptyPanel
              icon='assignment'
              title='未选中任务'
              description='从左侧队列点开一条演示工单，这里会展开表单快照、时间轴和审批操作。'
            />
          )}
        </SurfaceCard>
      </div>
    </div>
  )
}

function TaskDetail({
  task,
  comment,
  onComment,
  onApprove,
  onReject,
}: {
  task: ProcessTask
  comment: string
  onComment: (value: string) => void
  onApprove: () => void
  onReject: () => void
}) {
  const rich = task.id === PROCESS_DETAIL.id
  return (
    <div className='space-y-space-md'>
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div>
          <p className='font-code-sm text-foreground-muted-light'>
            流水号: {task.id}
          </p>
          <h2 className='font-headline-sm text-on-surface'>
            {rich ? PROCESS_DETAIL.title : task.title}
          </h2>
        </div>
        <div className='flex gap-1'>
          <Button variant='outline' size='sm'>
            <MaterialIcon name='print' size={16} />
          </Button>
          <Button variant='outline' size='sm'>
            <MaterialIcon name='open_in_new' size={16} />
          </Button>
        </div>
      </div>
      <dl className='grid gap-3 sm:grid-cols-2'>
        <Info label='发起申请时间' value={task.submittedAt ?? '—'} />
        <Info
          label='所属业务单元'
          value={rich ? PROCESS_DETAIL.unit : task.org}
        />
        <Info
          label='任务截止 SLA'
          value={rich ? PROCESS_DETAIL.sla : (task.sla ?? '—')}
        />
        <Info
          label='当前审批人'
          value={rich ? PROCESS_DETAIL.reviewer : task.reviewer}
        />
      </dl>

      {rich ? (
        <>
          <section>
            <h3 className='mb-2 flex items-center gap-1 font-headline-sm'>
              <MaterialIcon name='feed' size={18} />
              业务表单只读快照 (Form Data Snapshot)
            </h3>
            <p className='mb-3 font-label-sm text-foreground-muted-light'>
              快照校验码: {PROCESS_DETAIL.snapshot}
            </p>
            <div className='grid gap-3 sm:grid-cols-2'>
              <Info label='申请人档案及岗位' value={PROCESS_DETAIL.profile} />
              <Info label='工号 / 邮箱' value={PROCESS_DETAIL.employee} />
              <Info label='入职直属上级' value={PROCESS_DETAIL.manager} />
              <Info label='前置核准' value={PROCESS_DETAIL.managerNote} />
            </div>
            <p className='mt-3 font-label-sm text-foreground-muted-light'>
              {PROCESS_DETAIL.period}
            </p>
            <ul className='mt-2 space-y-1'>
              {PROCESS_DETAIL.privileges.map((item) => (
                <li
                  key={item.label}
                  className='flex items-center gap-2 font-body-sm'
                >
                  <MaterialIcon name={item.icon} size={16} />
                  {item.label}
                </li>
              ))}
            </ul>
            <p className='mt-3 font-body-sm text-on-surface-variant'>
              {PROCESS_DETAIL.reason}
            </p>
          </section>
          <section>
            <h3 className='mb-2 flex items-center gap-1 font-headline-sm'>
              <MaterialIcon name='timeline' size={18} />
              实时流程流转时间轴 (Visual Approval Timeline)
            </h3>
            <ol className='space-y-3'>
              {PROCESS_DETAIL.timeline.map((step) => (
                <li key={step.title} className='flex gap-3'>
                  <MaterialIcon
                    name={
                      step.state === 'done'
                        ? 'check_circle'
                        : step.state === 'current'
                          ? 'pending'
                          : 'radio_button_unchecked'
                    }
                    size={18}
                    className={
                      step.state === 'done'
                        ? 'text-status-success'
                        : step.state === 'current'
                          ? 'text-secondary'
                          : 'text-foreground-muted-light'
                    }
                  />
                  <div>
                    <div className='font-body-md-medium'>{step.title}</div>
                    <div className='font-label-sm text-foreground-muted-light'>
                      {step.time}
                    </div>
                    <p className='font-body-sm text-on-surface-variant'>
                      {step.note}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </>
      ) : (
        <p className='font-body-sm text-on-surface-variant'>{task.summary}</p>
      )}

      {task.tab === 'todo' ? (
        <section className='border-t border-border-light pt-space-md'>
          <h3 className='mb-2 flex items-center gap-1 font-headline-sm'>
            <MaterialIcon name='gavel' size={18} />
            审批决策与操作面板 (Approval Decision)
          </h3>
          <div className='mb-2 flex flex-wrap gap-1.5'>
            {COMMENT_TEMPLATES.map((item) => (
              <button
                key={item}
                type='button'
                className='rounded-full border border-border-light px-2 py-0.5 font-label-sm hover:bg-surface-container-low'
                onClick={() => onComment(item)}
              >
                「{item}」
              </button>
            ))}
          </div>
          <Textarea
            value={comment}
            onChange={(event) => onComment(event.target.value.slice(0, 300))}
            placeholder='办理意见 · 按画布支持 Markdown / 电子签名绑定（本地演示）'
          />
          <div className='mt-1 text-right font-label-sm text-foreground-muted-light'>
            {comment.length} / 300 字
          </div>
          <div className='mt-3 flex flex-wrap justify-end gap-2'>
            <Button
              variant='outline'
              disabled
              title='转办需流程接口，当前仅展示控件'
            >
              <MaterialIcon name='forward' size={16} />
              转办给他人
            </Button>
            <Button variant='destructive' onClick={onReject}>
              <MaterialIcon name='close' size={16} />
              驳回 (Reject)
            </Button>
            <Button onClick={onApprove}>
              <MaterialIcon name='check_circle' size={16} />
              同意并流转 (Approve)
            </Button>
          </div>
        </section>
      ) : (
        <p className='font-body-sm text-foreground-muted-light'>
          该条目当前不在待办队列，仅供查阅。
        </p>
      )}
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className='font-label-sm text-foreground-muted-light'>{label}</dt>
      <dd className='font-body-sm text-on-surface'>{value}</dd>
    </div>
  )
}
