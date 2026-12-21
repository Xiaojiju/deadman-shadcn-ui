import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuthority } from '@/api/authority'
import {
  definitionsApi,
  instancesApi,
  tasksApi,
  type FlowInstanceDetail,
  type FlowInstanceSummary,
  type FlowTask,
} from '@/api/process'
import { departmentsApi, usersApi } from '@/api/system'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { BlockSkeleton } from '@/components/business/block-skeleton'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { Forbidden } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import { SurfaceCard } from '@/components/business/surface-card'
import { UserAssigneePicker } from '@/features/process/assignee-pickers'
import {
  COMMENT_TEMPLATES,
  type ProcessTab,
} from '@/features/process/demo-data'
import { parseFormSchema } from '@/features/process/form-schema'
import { FormValuesPanel } from '@/features/process/form-values'

type QueueItem = {
  key: string
  kind: 'task' | 'instance'
  tab: Exclude<ProcessTab, 'all' | 'urgent'>
  urgent?: boolean
  title: string
  subtitle: string
  meta: string
  status: string
  taskId?: string
  instanceId: string
  waited?: string
}

function mapTask(task: FlowTask, tab: QueueItem['tab']): QueueItem {
  const dueSoon =
    Boolean(task.dueTime) &&
    new Date(task.dueTime!).getTime() - Date.now() < 24 * 3600 * 1000
  return {
    key: `task-${task.id}`,
    kind: 'task',
    tab,
    urgent: tab === 'todo' && dueSoon,
    title: task.defTitle || task.defKey || task.nodeName,
    subtitle: `${task.bizNo ?? ''} · ${task.nodeName}`,
    meta: task.assigneeNickname || task.status,
    status: task.status,
    taskId: task.id,
    instanceId: task.instanceId,
    waited: task.createTime,
  }
}

function mapInstance(item: FlowInstanceSummary): QueueItem {
  return {
    key: `inst-${item.id}`,
    kind: 'instance',
    tab: 'start',
    title: item.defTitle || item.defKey,
    subtitle: item.bizNo,
    meta: item.starterNickname || item.status,
    status: item.status,
    instanceId: item.id,
    waited: item.startedAt,
  }
}

export function ProcessTasksPage() {
  const { t } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<ProcessTab>('todo')
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState<string>()
  const [comment, setComment] = useState('')
  const [notify, setNotify] = useState(true)
  const [localNote, setLocalNote] = useState<string>()
  const [transferOpen, setTransferOpen] = useState(false)
  const [transferTarget, setTransferTarget] = useState('')
  const [transferComment, setTransferComment] = useState('')
  const [ccOpen, setCcOpen] = useState(false)
  const [ccTargets, setCcTargets] = useState('')
  const [ccComment, setCcComment] = useState('')
  const [addSignOpen, setAddSignOpen] = useState(false)
  const [addSignTargets, setAddSignTargets] = useState('')
  const [addSignComment, setAddSignComment] = useState('')

  const allowed = canOpen('/process/tasks')
  const pendingQuery = useQuery({
    queryKey: ['process-tasks', 'PENDING'],
    queryFn: () =>
      tasksApi.mine({
        status: 'PENDING',
        kind: 'APPROVE',
        current: 1,
        size: 50,
      }),
    enabled: allowed,
  })
  const approvedQuery = useQuery({
    queryKey: ['process-tasks', 'APPROVED'],
    queryFn: () =>
      tasksApi.mine({
        status: 'APPROVED',
        kind: 'APPROVE',
        current: 1,
        size: 50,
      }),
    enabled: allowed,
  })
  const rejectedQuery = useQuery({
    queryKey: ['process-tasks', 'REJECTED'],
    queryFn: () =>
      tasksApi.mine({
        status: 'REJECTED',
        kind: 'APPROVE',
        current: 1,
        size: 50,
      }),
    enabled: allowed,
  })
  const transferredQuery = useQuery({
    queryKey: ['process-tasks', 'TRANSFERRED'],
    queryFn: () =>
      tasksApi.mine({
        status: 'TRANSFERRED',
        kind: 'APPROVE',
        current: 1,
        size: 50,
      }),
    enabled: allowed,
  })
  const ccQuery = useQuery({
    queryKey: ['process-tasks', 'CC'],
    queryFn: () => tasksApi.mine({ kind: 'CC', current: 1, size: 50 }),
    enabled: allowed,
  })
  const startedQuery = useQuery({
    queryKey: ['process-instances', 'mine'],
    queryFn: () => instancesApi.page({ mine: true, current: 1, size: 50 }),
    enabled: allowed,
  })
  // 仅转办/抄送/加签选人时拉取；表单展示由实例详情 formFields 服务端组装，避免全量用户列表。
  const pickerOpen = transferOpen || ccOpen || addSignOpen
  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list(),
    enabled: allowed && pickerOpen,
  })
  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentsApi.list(),
    enabled: allowed && pickerOpen,
  })

  const todoItems = useMemo(
    () =>
      (pendingQuery.data?.records ?? []).map((task) => mapTask(task, 'todo')),
    [pendingQuery.data]
  )
  const doneItems = useMemo(() => {
    const approved = (approvedQuery.data?.records ?? []).map((task) =>
      mapTask(task, 'done')
    )
    const rejected = (rejectedQuery.data?.records ?? []).map((task) =>
      mapTask(task, 'done')
    )
    const transferred = (transferredQuery.data?.records ?? []).map((task) =>
      mapTask(task, 'done')
    )
    return [...approved, ...rejected, ...transferred]
  }, [approvedQuery.data, rejectedQuery.data, transferredQuery.data])
  const ccItems = useMemo(
    () => (ccQuery.data?.records ?? []).map((task) => mapTask(task, 'cc')),
    [ccQuery.data]
  )
  const ccUnreadCount = useMemo(
    () => ccItems.filter((item) => item.status === 'CC_UNREAD').length,
    [ccItems]
  )
  const startItems = useMemo(
    () => (startedQuery.data?.records ?? []).map(mapInstance),
    [startedQuery.data]
  )

  const allItems = useMemo(
    () => [...todoItems, ...doneItems, ...startItems, ...ccItems],
    [todoItems, doneItems, startItems, ccItems]
  )

  const filtered = useMemo(() => {
    const source =
      tab === 'all'
        ? allItems
        : tab === 'todo'
          ? todoItems
          : tab === 'urgent'
            ? todoItems.filter((item) => item.urgent)
            : tab === 'done'
              ? doneItems
              : tab === 'start'
                ? startItems
                : tab === 'cc'
                  ? ccItems
                  : []
    const keyword = query.trim()
    if (!keyword) return source
    return source.filter((item) =>
      `${item.title} ${item.subtitle} ${item.meta}`.includes(keyword)
    )
  }, [tab, query, allItems, todoItems, doneItems, startItems, ccItems])

  const selected =
    filtered.find((item) => item.key === selectedKey) ?? filtered[0]

  const detailQuery = useQuery({
    queryKey: ['process-instance', selected?.instanceId],
    queryFn: () => instancesApi.get(selected!.instanceId),
    enabled: Boolean(selected?.instanceId),
  })
  const definitionQuery = useQuery({
    queryKey: ['process-definition', detailQuery.data?.definitionId],
    queryFn: () => definitionsApi.get(detailQuery.data!.definitionId),
    enabled: Boolean(detailQuery.data?.definitionId),
  })

  const completeMutation = useMutation({
    mutationFn: (decision: 'APPROVED' | 'REJECTED') => {
      if (!selected?.taskId) throw new Error('当前条目不可办理')
      return tasksApi.complete(selected.taskId, {
        decision,
        comment: comment.trim() || undefined,
      })
    },
    onSuccess: (_detail, decision) => {
      setComment('')
      setLocalNote(
        decision === 'APPROVED' ? '已同意并写入服务器' : '已驳回并写入服务器'
      )
      queryClient.invalidateQueries({ queryKey: ['process-tasks'] })
      queryClient.invalidateQueries({ queryKey: ['process-instances'] })
      queryClient.invalidateQueries({ queryKey: ['process-instance'] })
    },
    onError: (error: Error) => setLocalNote(error.message),
  })

  const transferMutation = useMutation({
    mutationFn: () => {
      if (!selected?.taskId) throw new Error('当前条目不可转办')
      if (!transferTarget.trim()) throw new Error('请选择转办目标')
      return tasksApi.transfer(selected.taskId, {
        targetUserId: transferTarget.trim(),
        comment: transferComment.trim() || comment.trim() || undefined,
      })
    },
    onSuccess: () => {
      setTransferOpen(false)
      setTransferTarget('')
      setTransferComment('')
      setComment('')
      setLocalNote('已转办，原任务留痕为 TRANSFERRED')
      queryClient.invalidateQueries({ queryKey: ['process-tasks'] })
      queryClient.invalidateQueries({ queryKey: ['process-instances'] })
      queryClient.invalidateQueries({ queryKey: ['process-instance'] })
    },
    onError: (error: Error) => setLocalNote(error.message),
  })

  const ccMutation = useMutation({
    mutationFn: () => {
      if (!selected?.taskId) throw new Error('当前条目不可抄送')
      const userIds = ccTargets
        .split(/[,，\s]+/)
        .map((part) => part.trim())
        .filter(Boolean)
      if (userIds.length === 0) throw new Error('请选择抄送对象')
      return tasksApi.cc(selected.taskId, {
        userIds,
        comment: ccComment.trim() || comment.trim() || undefined,
      })
    },
    onSuccess: () => {
      setCcOpen(false)
      setCcTargets('')
      setCcComment('')
      setLocalNote('已发送抄送')
      queryClient.invalidateQueries({ queryKey: ['process-tasks'] })
      queryClient.invalidateQueries({ queryKey: ['process-instance'] })
    },
    onError: (error: Error) => setLocalNote(error.message),
  })

  const readCcMutation = useMutation({
    mutationFn: () => {
      if (!selected?.taskId) throw new Error('当前条目不可标已阅')
      return tasksApi.read(selected.taskId)
    },
    onSuccess: () => {
      setLocalNote('抄送已标为已阅')
      queryClient.invalidateQueries({ queryKey: ['process-tasks'] })
    },
    onError: (error: Error) => setLocalNote(error.message),
  })

  const addSignMutation = useMutation({
    mutationFn: () => {
      if (!selected?.taskId) throw new Error('当前条目不可加签')
      const userIds = addSignTargets
        .split(/[,，\s]+/)
        .map((part) => part.trim())
        .filter(Boolean)
      if (userIds.length === 0) throw new Error('请选择加签人')
      return tasksApi.addSign(selected.taskId, {
        userIds,
        comment: addSignComment.trim() || comment.trim() || undefined,
      })
    },
    onSuccess: () => {
      setAddSignOpen(false)
      setAddSignTargets('')
      setAddSignComment('')
      setLocalNote('已加签：同节点新增审批待办，需全部办结后推进')
      queryClient.invalidateQueries({ queryKey: ['process-tasks'] })
      queryClient.invalidateQueries({ queryKey: ['process-instance'] })
    },
    onError: (error: Error) => setLocalNote(error.message),
  })

  const tabs: { id: ProcessTab; label: string; count: number }[] = [
    { id: 'all', label: '全部', count: allItems.length },
    { id: 'todo', label: '待我审批', count: todoItems.length },
    {
      id: 'urgent',
      label: '加急审批',
      count: todoItems.filter((item) => item.urgent).length,
    },
    { id: 'done', label: '我已审批', count: doneItems.length },
    { id: 'start', label: '我发起的', count: startItems.length },
    { id: 'cc', label: '抄送我的', count: ccItems.length },
  ]

  const listPending =
    tab === 'todo' || tab === 'urgent'
      ? pendingQuery.isPending
      : tab === 'done'
        ? approvedQuery.isPending ||
          rejectedQuery.isPending ||
          transferredQuery.isPending
        : tab === 'start'
          ? startedQuery.isPending
          : tab === 'cc'
            ? ccQuery.isPending
            : pendingQuery.isPending ||
              approvedQuery.isPending ||
              rejectedQuery.isPending ||
              transferredQuery.isPending ||
              startedQuery.isPending ||
              ccQuery.isPending

  if (!authPending && !allowed) return <Forbidden />

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('process.tasks')}
        badge={
          <>
            <Badge>{t('process.tasksBadge')}</Badge>
            <Badge>{t('process.bpmn')}</Badge>
          </>
        }
        description={t('process.tasksSubtitle')}
        status={
          <span className='inline-flex items-center gap-2 rounded-lg bg-surface-container-low px-3 py-1.5 font-label-sm text-foreground-muted-light'>
            <span className='h-2 w-2 animate-pulse rounded-full bg-status-success' />
            {t('process.runtime')}
          </span>
        }
        actions={
          <>
            <RefreshButton
              spinning={
                pendingQuery.isFetching ||
                approvedQuery.isFetching ||
                rejectedQuery.isFetching ||
                transferredQuery.isFetching ||
                ccQuery.isFetching ||
                startedQuery.isFetching
              }
              label={t('common.refresh')}
              onClick={() => {
                void queryClient.invalidateQueries({
                  queryKey: ['process-tasks'],
                })
                void queryClient.invalidateQueries({
                  queryKey: ['process-instances', 'mine'],
                })
              }}
            />
            <Button variant='outline' disabled title={t('common.unsupported')}>
              <MaterialIcon name='download' size={16} />
              {t('process.exportList')}
            </Button>
            <Button disabled title={t('copy.task.batchDisabled')}>
              <MaterialIcon name='done_all' size={16} />
              {t('process.batchApprove')}
            </Button>
          </>
        }
      />

      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        <Metric
          title={t('copy.task.pending')}
          glyph='pending_actions'
          glyphClass='text-status-destructive'
          value={todoItems.length}
          max={Math.max(allItems.length, 1)}
          chip={`临近 SLA ${todoItems.filter((item) => item.urgent).length} 项`}
          chipClass='bg-status-destructive-bg-light text-status-destructive'
          meta='来自 /api/process/tasks/mine'
          metaClass='text-status-success'
          metaIcon='verified'
          barClass='bg-status-destructive'
        />
        <Metric
          title={t('copy.task.done')}
          glyph='task_alt'
          glyphClass='text-secondary'
          value={doneItems.length}
          max={Math.max(allItems.length, 1)}
          chip='同意 / 驳回'
          chipClass='bg-secondary-fixed text-on-secondary-fixed'
          meta='含 APPROVED 与 REJECTED'
          barClass='bg-secondary'
        />
        <Metric
          title={t('copy.task.mine')}
          glyph='outgoing_mail'
          glyphClass='text-secondary'
          value={startItems.length}
          max={Math.max(allItems.length, 1)}
          chip={`全部 ${startItems.length} 项`}
          chipClass='bg-status-info-bg-light text-status-info'
          meta='mine=true 实例列表'
          barClass='bg-secondary'
        />
        <Metric
          title={t('copy.task.cc')}
          glyph='forward_to_inbox'
          glyphClass='text-status-warning'
          value={ccUnreadCount}
          max={Math.max(ccItems.length, 1)}
          chip={`全部抄送 ${ccItems.length}`}
          chipClass='bg-status-warning-bg-light text-status-warning'
          meta='kind=CC · CC_UNREAD'
          metaClass='text-status-success'
          metaIcon='verified'
          barClass='bg-secondary'
        />
      </div>

      <SurfaceCard className='space-y-3.5 p-4'>
        <label className='relative block'>
          <MaterialIcon
            name='search'
            size={18}
            className='pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-foreground-muted-light'
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder='按流水号、流程名称或状态筛选…'
            className='h-10 w-full rounded-lg border border-input bg-transparent pr-24 pl-10 font-body-sm text-on-surface placeholder:text-foreground-muted-light focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none'
          />
        </label>
        <div className='flex items-center gap-2 overflow-x-auto'>
          {tabs.map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type='button'
                onClick={() => {
                  setTab(item.id)
                  setSelectedKey(undefined)
                  setLocalNote(undefined)
                }}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 font-label-sm',
                  active
                    ? 'bg-primary font-semibold text-primary-foreground shadow-xs'
                    : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                )}
              >
                {item.label}
                <span className='font-code-sm text-[11px] opacity-80'>
                  ({item.count})
                </span>
              </button>
            )
          })}
        </div>
      </SurfaceCard>

      {localNote ? (
        <p className='font-label-sm text-foreground-muted-light'>{localNote}</p>
      ) : (
        <p className='font-label-sm text-foreground-muted-light'>
          {t('process.gap')}
        </p>
      )}

      <div className='grid grid-cols-1 items-start gap-6 lg:grid-cols-12'>
        <div className='flex flex-col gap-3 lg:col-span-4'>
          <div className='flex items-center justify-between px-1'>
            <span className='font-label-sm font-semibold tracking-wider text-foreground-muted-light uppercase'>
              队列（当前 {filtered.length} 条）
            </span>
          </div>
          {listPending ? (
            <SurfaceCard>
              <BlockSkeleton rows={6} />
            </SurfaceCard>
          ) : filtered.length === 0 ? (
            <SurfaceCard>
              <EmptyPanel
                dense
                icon='inbox'
                title={t('copy.task.noMatch')}
                description={
                  tab === 'cc'
                    ? '暂无抄送；办理人可在待办中发起抄送。'
                    : '换一个分类或清空搜索；数据来自流程引擎 API。'
                }
              />
            </SurfaceCard>
          ) : (
            filtered.map((item) => (
              <button
                key={item.key}
                type='button'
                onClick={() => {
                  setSelectedKey(item.key)
                  setComment('')
                  setLocalNote(undefined)
                }}
                className={cn(
                  'rounded-xl bg-surface-container-lowest p-4 text-left shadow-xs transition-all',
                  selected?.key === item.key
                    ? 'border-2 border-secondary shadow-sm ring-4 ring-secondary/10'
                    : 'border border-border-light/80 hover:border-outline-variant hover:shadow-sm'
                )}
              >
                <div className='mb-2 flex items-center justify-between gap-2'>
                  <span className='font-code-sm text-xs font-semibold text-foreground-muted-light'>
                    #{item.subtitle || item.instanceId}
                  </span>
                  <Badge tone={item.urgent ? 'destructive' : 'default'}>
                    {item.status}
                  </Badge>
                </div>
                <h2 className='mb-2 font-body-md-medium leading-snug text-on-surface'>
                  {item.title}
                </h2>
                <div className='flex items-center justify-between gap-2 border-t border-border-light/60 pt-2 font-body-sm text-on-surface-variant'>
                  <span className='truncate'>{item.meta}</span>
                  <span className='shrink-0 font-code-sm text-[11px]'>
                    {item.waited ?? ''}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        <div className='flex flex-col gap-5 lg:col-span-8'>
          {listPending && !selected ? (
            <SurfaceCard>
              <BlockSkeleton rows={8} />
            </SurfaceCard>
          ) : selected ? (
            <TaskDetailPanel
              item={selected}
              detail={detailQuery.data}
              formSchemaJson={definitionQuery.data?.formSchemaJson}
              loading={detailQuery.isLoading || definitionQuery.isLoading}
              comment={comment}
              notify={notify}
              busy={
                completeMutation.isPending ||
                transferMutation.isPending ||
                ccMutation.isPending ||
                readCcMutation.isPending ||
                addSignMutation.isPending
              }
              onComment={setComment}
              onNotify={setNotify}
              onApprove={() => completeMutation.mutate('APPROVED')}
              onReject={() => completeMutation.mutate('REJECTED')}
              onTransfer={() => {
                setTransferTarget('')
                setTransferComment(comment)
                setTransferOpen(true)
              }}
              onCc={() => {
                setCcTargets('')
                setCcComment(comment)
                setCcOpen(true)
              }}
              onAddSign={() => {
                setAddSignTargets('')
                setAddSignComment(comment)
                setAddSignOpen(true)
              }}
              onReadCc={() => readCcMutation.mutate()}
            />
          ) : (
            <SurfaceCard className='p-space-md'>
              <EmptyPanel
                icon='assignment'
                title={t('copy.task.none')}
                description='从左侧队列点开一条工单，查看时间轴并办理。'
              />
            </SurfaceCard>
          )}
        </div>
      </div>

      <Dialog
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title={t('copy.task.transfer')}
        description='将当前待办交给他人继续办理，不推进流程节点。'
        footer={
          <div className='flex justify-end gap-2'>
            <Button variant='outline' onClick={() => setTransferOpen(false)}>
              取消
            </Button>
            <Button
              disabled={transferMutation.isPending || !transferTarget.trim()}
              onClick={() => transferMutation.mutate()}
            >
              确认转办
            </Button>
          </div>
        }
      >
        <div className='space-y-3'>
          <div className='space-y-1.5'>
            <span className='font-label-sm font-medium'>目标办理人</span>
            <UserAssigneePicker
              users={usersQuery.data ?? []}
              departments={departmentsQuery.data ?? []}
              value={transferTarget}
              onChange={setTransferTarget}
              placeholder='选择转办对象'
            />
          </div>
          <Textarea
            value={transferComment}
            onChange={(event) => setTransferComment(event.target.value)}
            placeholder='转办说明（可选）'
            rows={3}
          />
        </div>
      </Dialog>

      <Dialog
        open={ccOpen}
        onClose={() => setCcOpen(false)}
        title={t('copy.task.notify')}
        description='知会指定同事，不推进流程、不进入办理时间轴。'
        footer={
          <div className='flex justify-end gap-2'>
            <Button variant='outline' onClick={() => setCcOpen(false)}>
              取消
            </Button>
            <Button
              disabled={ccMutation.isPending || !ccTargets.trim()}
              onClick={() => ccMutation.mutate()}
            >
              发送抄送
            </Button>
          </div>
        }
      >
        <div className='space-y-3'>
          <div className='space-y-1.5'>
            <span className='font-label-sm font-medium'>抄送对象</span>
            <UserAssigneePicker
              users={usersQuery.data ?? []}
              departments={departmentsQuery.data ?? []}
              value={ccTargets}
              multiple
              onChange={setCcTargets}
              placeholder='选择抄送对象（可多选）'
            />
          </div>
          <Textarea
            value={ccComment}
            onChange={(event) => setCcComment(event.target.value)}
            placeholder='抄送说明（可选）'
            rows={3}
          />
        </div>
      </Dialog>

      <Dialog
        open={addSignOpen}
        onClose={() => setAddSignOpen(false)}
        title={t('copy.task.addSign')}
        description='同节点新增审批人；你与加签人办结后才会推进（或签节点不可用）。'
        footer={
          <div className='flex justify-end gap-2'>
            <Button variant='outline' onClick={() => setAddSignOpen(false)}>
              取消
            </Button>
            <Button
              disabled={addSignMutation.isPending || !addSignTargets.trim()}
              onClick={() => addSignMutation.mutate()}
            >
              确认加签
            </Button>
          </div>
        }
      >
        <div className='space-y-3'>
          <div className='space-y-1.5'>
            <span className='font-label-sm font-medium'>加签人</span>
            <UserAssigneePicker
              users={usersQuery.data ?? []}
              departments={departmentsQuery.data ?? []}
              value={addSignTargets}
              multiple
              onChange={setAddSignTargets}
              placeholder='选择加签人（可多选）'
            />
          </div>
          <Textarea
            value={addSignComment}
            onChange={(event) => setAddSignComment(event.target.value)}
            placeholder='加签说明（可选）'
            rows={3}
          />
        </div>
      </Dialog>
    </div>
  )
}

function TaskDetailPanel({
  item,
  detail,
  formSchemaJson,
  loading,
  comment,
  notify,
  busy,
  onComment,
  onNotify,
  onApprove,
  onReject,
  onTransfer,
  onCc,
  onAddSign,
  onReadCc,
}: {
  item: QueueItem
  detail?: FlowInstanceDetail
  formSchemaJson?: string | null
  loading: boolean
  comment: string
  notify: boolean
  busy: boolean
  onComment: (value: string) => void
  onNotify: (value: boolean) => void
  onApprove: () => void
  onReject: () => void
  onTransfer: () => void
  onCc: () => void
  onAddSign: () => void
  onReadCc: () => void
}) {
  const formSchema = parseFormSchema(formSchemaJson)
  return (
    <>
      <SurfaceCard className='border border-border-light/70 p-6 shadow-xs'>
        <div className='mb-4 flex flex-col justify-between gap-3 border-b border-border-light/60 pb-4 md:flex-row md:items-center'>
          <div>
            <div className='flex flex-wrap items-center gap-2'>
              <span className='rounded bg-secondary-fixed px-2 py-0.5 font-code-sm font-semibold text-on-secondary-fixed'>
                {detail?.defTitle || item.title}
              </span>
              <span className='font-code-sm text-foreground-muted-light'>
                流水号: {detail?.bizNo || item.subtitle}
              </span>
            </div>
            <h2 className='mt-1 font-headline-sm leading-snug text-on-surface'>
              {item.title}
            </h2>
          </div>
          <Badge>{detail?.status || item.status}</Badge>
        </div>
        <div className='grid grid-cols-2 gap-3 rounded-lg border border-border-light/60 bg-surface-container-low p-3.5 md:grid-cols-4'>
          <Meta
            label='发起时间'
            value={detail?.startedAt ?? item.waited ?? '—'}
            code
          />
          <Meta label='定义键' value={detail?.defKey ?? '—'} />
          <Meta label='当前节点' value={detail?.currentNodeCode ?? '—'} code />
          <Meta
            label='发起人'
            value={detail?.starterNickname ?? '—'}
            valueClass='text-secondary'
          />
        </div>
      </SurfaceCard>

      <SurfaceCard className='border border-border-light/70 p-6 shadow-xs'>
        <FormValuesPanel
          title={formSchema?.title || '申请表单'}
          formJson={detail?.formJson}
          formFields={detail?.formFields}
          schema={formSchema}
          loading={loading}
        />
      </SurfaceCard>

      <SurfaceCard className='border border-border-light/70 p-6 shadow-xs'>
        <h3 className='mb-3 font-headline-sm'>审批时间轴</h3>
        {loading ? (
          <BlockSkeleton rows={4} className='p-0' />
        ) : !detail?.timeline?.length ? (
          <p className='font-body-sm text-foreground-muted-light'>
            暂无任务记录
          </p>
        ) : (
          <ol className='flex flex-col'>
            {detail.timeline.map((step, index) => (
              <li key={step.id} className='flex gap-3'>
                <div className='relative flex w-5 shrink-0 flex-col items-center'>
                  {index < detail.timeline.length - 1 ? (
                    <span
                      className='absolute top-5 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-border-light'
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={cn(
                      'relative z-10 flex size-5 items-center justify-center rounded-full',
                      step.status === 'PENDING'
                        ? 'bg-primary text-primary-foreground'
                        : step.status === 'APPROVED'
                          ? 'bg-status-success text-white'
                          : 'bg-surface-container-high text-foreground-muted-light'
                    )}
                  >
                    <MaterialIcon
                      name={step.status === 'PENDING' ? 'pending' : 'check'}
                      size={14}
                    />
                  </span>
                </div>
                <div
                  className={cn(
                    'min-w-0 flex-1',
                    index < detail.timeline.length - 1 && 'pb-4'
                  )}
                >
                  <div className='font-body-md-medium text-on-surface'>
                    {step.nodeName} · {step.status}
                  </div>
                  <p className='font-label-sm text-foreground-muted-light'>
                    {step.assigneeNickname || step.assigneeUserId || '—'}
                    {step.completedAt ? ` · ${step.completedAt}` : ''}
                    {step.commentText ? ` · ${step.commentText}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </SurfaceCard>

      {item.tab === 'todo' && item.taskId ? (
        <SurfaceCard className='space-y-4 border border-border-light/70 p-6 shadow-xs'>
          <h3 className='font-headline-sm'>办理意见</h3>
          <div className='flex flex-wrap gap-2'>
            {COMMENT_TEMPLATES.map((text) => (
              <Button
                key={text}
                size='sm'
                variant='outline'
                onClick={() => onComment(text)}
              >
                {text}
              </Button>
            ))}
          </div>
          <Textarea
            value={comment}
            onChange={(event) => onComment(event.target.value)}
            placeholder='填写审批意见（可选）'
            rows={4}
          />
          <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
            <label className='flex items-center gap-2 font-body-sm text-on-surface-variant'>
              <Checkbox
                checked={notify}
                onCheckedChange={(next) => onNotify(next === true)}
              />
              办理后通知相关人（本地开关，暂不落库；请用「抄送」指定人员）
            </label>
            <div className='flex flex-wrap justify-end gap-2'>
              <Button disabled={busy} onClick={onApprove}>
                同意
              </Button>
              <Button variant='outline' disabled={busy} onClick={onReject}>
                驳回
              </Button>
              <Button variant='outline' disabled={busy} onClick={onTransfer}>
                转办
              </Button>
              <Button variant='outline' disabled={busy} onClick={onAddSign}>
                加签
              </Button>
              <Button variant='outline' disabled={busy} onClick={onCc}>
                抄送
              </Button>
            </div>
          </div>
        </SurfaceCard>
      ) : item.tab === 'cc' && item.taskId ? (
        <SurfaceCard className='space-y-4 border border-border-light/70 p-6 shadow-xs'>
          <h3 className='font-headline-sm'>抄送知会</h3>
          <p className='font-body-sm text-on-surface-variant'>
            状态：{item.status}
            {item.status === 'CC_UNREAD'
              ? ' · 未阅，确认后标记已阅'
              : ' · 已阅'}
          </p>
          {item.status === 'CC_UNREAD' ? (
            <Button disabled={busy} onClick={onReadCc}>
              标为已阅
            </Button>
          ) : (
            <p className='font-label-sm text-foreground-muted-light'>
              抄送不参与审批推进，仅供知会。
            </p>
          )}
        </SurfaceCard>
      ) : (
        <SurfaceCard className='border border-border-light/70 p-6 shadow-xs'>
          <p className='font-body-sm text-foreground-muted-light'>
            当前条目不在待办队列，仅供查阅。
          </p>
        </SurfaceCard>
      )}
    </>
  )
}

function Metric({
  title,
  glyph,
  glyphClass,
  value,
  max,
  chip,
  chipClass,
  meta,
  metaClass,
  metaIcon,
  barClass,
}: {
  title: string
  glyph: string
  glyphClass: string
  value: number
  /** 进度分母；为 0 或 value 为 0 时不展示填充 */
  max: number
  chip: string
  chipClass: string
  meta: string
  metaClass?: string
  metaIcon?: string
  barClass: string
}) {
  const ratio =
    value <= 0 || max <= 0 ? 0 : Math.min(100, Math.round((value / max) * 100))
  return (
    <SurfaceCard className='border border-border-light/70 p-4 shadow-xs'>
      <div className='mb-2 flex items-center justify-between'>
        <span className='font-label-sm font-semibold text-on-surface'>
          {title}
        </span>
        <MaterialIcon name={glyph} size={20} className={glyphClass} />
      </div>
      <div className='font-headline-lg text-2xl font-bold text-on-surface'>
        {value}{' '}
        <span className='text-sm font-normal text-foreground-muted-light'>
          个
        </span>
      </div>
      <span
        className={cn(
          'mt-1 inline-flex rounded px-2 py-0.5 font-label-sm',
          chipClass
        )}
      >
        {chip}
      </span>
      <div
        className={cn(
          'mt-1 flex items-center gap-1 font-label-sm text-foreground-muted-light',
          metaClass
        )}
      >
        {metaIcon ? <MaterialIcon name={metaIcon} size={14} /> : null}
        {meta}
      </div>
      <div className='mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-container-low'>
        {ratio > 0 ? (
          <div
            className={cn('h-full rounded-full transition-[width]', barClass)}
            style={{ width: `${ratio}%` }}
          />
        ) : null}
      </div>
    </SurfaceCard>
  )
}

function Meta({
  label,
  value,
  code,
  valueClass,
}: {
  label: string
  value: string
  code?: boolean
  valueClass?: string
}) {
  return (
    <div className='flex flex-col gap-0.5'>
      <span className='font-label-sm text-foreground-muted-light'>{label}</span>
      <span
        className={cn(
          code ? 'font-code-sm' : 'font-body-sm',
          'text-on-surface',
          valueClass
        )}
      >
        {value}
      </span>
    </div>
  )
}
