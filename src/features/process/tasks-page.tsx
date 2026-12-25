import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import {
  definitionsApi,
  instancesApi,
  processDirectoryApi,
  tasksApi,
  type FlowDefinitionDetail,
  type FlowInstanceDetail,
  type FlowTask,
} from '@/api/process'
import { departmentsApi } from '@/api/system'
import { cn, formatDateTime, parseApiDateTime } from '@/lib/utils'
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
import { Textarea } from '@/components/ui/textarea'
import { BlockSkeleton } from '@/components/business/block-skeleton'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { Forbidden } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import {
  SplitLayout,
  SplitListBody,
  SplitListHeader,
  SplitListPanel,
  SplitMain,
} from '@/components/business/split-pane'
import { splitListItemClass } from '@/components/business/split-pane-style'
import { UserAssigneePicker } from '@/features/process/assignee-pickers'
import { parseFormSchema } from '@/features/process/form-schema'
import {
  mapCatalogRoles,
  mapCatalogUsers,
} from '@/features/process/process-assignee-catalog'
import { ProcessAttachmentGallery } from '@/features/process/process-attachment-gallery'
import {
  mapDirectoryDepartments,
  mapDirectoryUsers,
} from '@/features/process/process-directory'
import { ProcessFlowPreview } from '@/features/process/process-flow-preview'
import {
  extractAttachments,
  formatStayDuration,
  normalizeUrgency,
  taskDisplayTitle,
  timelineStepKind,
  urgencyRank,
  type UrgencyCode,
} from '@/features/process/process-inbox-meta'
import { ProcessReadonlyForm } from '@/features/process/process-readonly-form'
import { parseDraftForm } from '@/features/process/start-draft-meta'

type UrgencyFilter = 'all' | UrgencyCode
type SortKey = 'stay' | 'time' | 'urgency'

/**
 * 我的待办任务：左侧队列 + 右侧审批详情，主内容布局对齐已办与归档。
 */
export function ProcessTasksPage() {
  const { t, i18n } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [urgency, setUrgency] = useState<UrgencyFilter>('all')
  const [sort, setSort] = useState<SortKey>('stay')
  const [selectedId, setSelectedId] = useState<string>()
  const [comment, setComment] = useState('')
  const [transferOpen, setTransferOpen] = useState(false)
  const [transferTarget, setTransferTarget] = useState('')
  const [transferComment, setTransferComment] = useState('')
  const [ccOpen, setCcOpen] = useState(false)
  const [ccTargets, setCcTargets] = useState('')
  const [ccComment, setCcComment] = useState('')
  const [addSignOpen, setAddSignOpen] = useState(false)
  const [addSignTargets, setAddSignTargets] = useState('')
  const [addSignComment, setAddSignComment] = useState('')
  const [modelOpen, setModelOpen] = useState(false)

  const allowed = canOpen('/process/tasks')
  const pendingQuery = useQuery({
    queryKey: ['process-tasks', 'PENDING'],
    queryFn: () =>
      tasksApi.mine({
        status: 'PENDING',
        kind: 'APPROVE',
        current: 1,
        size: 100,
      }),
    enabled: allowed,
  })
  const ccQuery = useQuery({
    queryKey: ['process-tasks', 'CC'],
    queryFn: () => tasksApi.mine({ kind: 'CC', current: 1, size: 50 }),
    enabled: allowed,
  })

  const pendingItems = useMemo(
    () => pendingQuery.data?.records ?? [],
    [pendingQuery.data]
  )
  const ccUnread = useMemo(
    () =>
      (ccQuery.data?.records ?? []).filter(
        (task) => task.status === 'CC_UNREAD'
      ),
    [ccQuery.data]
  )
  const inbox = useMemo(
    () => [...pendingItems, ...ccUnread],
    [pendingItems, ccUnread]
  )

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    const rows = inbox.filter((task) => {
      if (urgency !== 'all' && normalizeUrgency(task.urgency) !== urgency) {
        return false
      }
      if (!keyword) return true
      const hay =
        `${taskDisplayTitle(task)} ${task.bizNo ?? ''} ${task.starterNickname ?? ''} ${task.defTitle ?? ''}`.toLowerCase()
      return hay.includes(keyword)
    })
    return [...rows].sort((a, b) => {
      if (sort === 'urgency') {
        const diff = urgencyRank(a.urgency) - urgencyRank(b.urgency)
        if (diff !== 0) return diff
      }
      if (sort === 'time') {
        return (
          (parseApiDateTime(b.startedAt || b.createTime)?.getTime() ?? 0) -
          (parseApiDateTime(a.startedAt || a.createTime)?.getTime() ?? 0)
        )
      }
      return (
        (parseApiDateTime(a.createTime)?.getTime() ?? 0) -
        (parseApiDateTime(b.createTime)?.getTime() ?? 0)
      )
    })
  }, [inbox, query, urgency, sort])

  const selected =
    filtered.find((item) => item.id === selectedId) ?? filtered[0] ?? null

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
  const catalogQuery = useQuery({
    queryKey: ['process-definition-assignee-catalog', definitionQuery.data?.id],
    queryFn: async () => {
      const catalog = await definitionsApi.assigneeCatalog(
        definitionQuery.data!.id
      )
      return {
        users: mapCatalogUsers(catalog.users ?? []),
        roles: mapCatalogRoles(catalog.roles ?? []),
      }
    },
    enabled: modelOpen && Boolean(definitionQuery.data?.id),
    staleTime: 60_000,
  })
  const modelFormValues = useMemo(
    () => parseDraftForm(detailQuery.data?.formJson),
    [detailQuery.data?.formJson]
  )

  const pickerOpen = transferOpen || ccOpen || addSignOpen
  const directoryQuery = useQuery({
    queryKey: ['process-directory'],
    queryFn: () => processDirectoryApi.get(),
    enabled: allowed && pickerOpen,
    staleTime: 60_000,
  })
  const pickerUsers = useMemo(
    () => mapDirectoryUsers(directoryQuery.data?.users ?? []),
    [directoryQuery.data]
  )
  const pickerDepartments = useMemo(
    () => mapDirectoryDepartments(directoryQuery.data?.departments ?? []),
    [directoryQuery.data]
  )
  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentsApi.list(),
    enabled: allowed && modelOpen,
  })

  function refreshInbox() {
    void queryClient.invalidateQueries({ queryKey: ['process-tasks'] })
    void queryClient.invalidateQueries({ queryKey: ['process-instance'] })
  }

  const completeMutation = useMutation({
    mutationFn: (decision: 'APPROVED' | 'REJECTED') => {
      if (!selected?.id) throw new Error(t('process.inboxNeedTask'))
      if (decision === 'REJECTED' && !comment.trim()) {
        throw new Error(t('process.inboxRejectNeedComment'))
      }
      return tasksApi.complete(selected.id, {
        decision,
        comment: comment.trim() || undefined,
      })
    },
    onSuccess: (_detail, decision) => {
      setComment('')
      toast.success(
        decision === 'APPROVED'
          ? t('process.inboxApproved')
          : t('process.inboxRejected')
      )
      refreshInbox()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const transferMutation = useMutation({
    mutationFn: () => {
      if (!selected?.id) throw new Error(t('process.inboxNeedTask'))
      if (!transferTarget.trim())
        throw new Error(t('process.inboxNeedTransfer'))
      return tasksApi.transfer(selected.id, {
        targetUserId: transferTarget.trim(),
        comment: transferComment.trim() || comment.trim() || undefined,
      })
    },
    onSuccess: () => {
      setTransferOpen(false)
      setTransferTarget('')
      setTransferComment('')
      setComment('')
      toast.success(t('process.inboxTransferred'))
      refreshInbox()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const ccMutation = useMutation({
    mutationFn: () => {
      if (!selected?.id) throw new Error(t('process.inboxNeedTask'))
      const userIds = ccTargets
        .split(/[,，\s]+/)
        .map((part) => part.trim())
        .filter(Boolean)
      if (userIds.length === 0) throw new Error(t('process.inboxNeedCc'))
      return tasksApi.cc(selected.id, {
        userIds,
        comment: ccComment.trim() || comment.trim() || undefined,
      })
    },
    onSuccess: () => {
      setCcOpen(false)
      setCcTargets('')
      setCcComment('')
      toast.success(t('process.inboxCcSent'))
      refreshInbox()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const addSignMutation = useMutation({
    mutationFn: () => {
      if (!selected?.id) throw new Error(t('process.inboxNeedTask'))
      const userIds = addSignTargets
        .split(/[,，\s]+/)
        .map((part) => part.trim())
        .filter(Boolean)
      if (userIds.length === 0) throw new Error(t('process.inboxNeedAddSign'))
      return tasksApi.addSign(selected.id, {
        userIds,
        comment: addSignComment.trim() || comment.trim() || undefined,
      })
    },
    onSuccess: () => {
      setAddSignOpen(false)
      setAddSignTargets('')
      setAddSignComment('')
      toast.success(t('process.inboxAddSigned'))
      refreshInbox()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const readCcMutation = useMutation({
    mutationFn: () => {
      if (!selected?.id) throw new Error(t('process.inboxNeedTask'))
      return tasksApi.read(selected.id)
    },
    onSuccess: () => {
      toast.success(t('process.inboxCcRead'))
      refreshInbox()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const busy =
    completeMutation.isPending ||
    transferMutation.isPending ||
    ccMutation.isPending ||
    addSignMutation.isPending ||
    readCcMutation.isPending

  const listSortLabel =
    sort === 'time'
      ? t('process.inboxListSortTime')
      : sort === 'urgency'
        ? t('process.inboxListSortUrgency')
        : t('process.inboxListSortStay')

  if (!authPending && !allowed) return <Forbidden />

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('nav.processTasks')}
        description={t('process.inboxSubtitle')}
        badge={
          <span className='inline-flex items-center rounded-full bg-secondary-fixed px-2.5 py-0.5 font-label-sm font-semibold text-secondary'>
            {t('process.inboxPendingCount', { count: pendingItems.length })}
          </span>
        }
        actions={
          <>
            <span className='inline-flex items-center gap-1.5 font-body-sm text-foreground-muted-light'>
              <MaterialIcon name='schedule' size={16} />
              {t('process.inboxUpdated')}
            </span>
            <RefreshButton
              spinning={pendingQuery.isFetching || ccQuery.isFetching}
              onClick={() => {
                void pendingQuery.refetch()
                void ccQuery.refetch()
                void detailQuery.refetch()
              }}
            />
          </>
        }
      />

      <div className='flex flex-col gap-3 rounded-lg border border-border-light bg-surface-light p-3 shadow-xs lg:flex-row lg:items-center lg:justify-between'>
        <div className='flex items-center gap-1 rounded-md border border-border-light bg-surface-muted-light p-1'>
          {(
            [
              ['all', t('process.inboxFilterAll')],
              ['URGENT', t('process.startUrgencyUrgent')],
              ['IMPORTANT', t('process.startUrgencyImportant')],
              ['NORMAL', t('process.startUrgencyNormal')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type='button'
              onClick={() => setUrgency(id)}
              className={cn(
                'rounded px-3 py-1 font-label-sm transition-all',
                urgency === id
                  ? 'bg-surface-light font-semibold text-foreground-light shadow-xs'
                  : 'text-foreground-muted-light hover:text-foreground-light'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className='flex flex-wrap items-center gap-2.5'>
          <Select
            value={sort}
            onValueChange={(value) => setSort(value as SortKey)}
          >
            <SelectTrigger className='h-9 min-w-52'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='stay'>{t('process.inboxSortStay')}</SelectItem>
              <SelectItem value='time'>{t('process.inboxSortTime')}</SelectItem>
              <SelectItem value='urgency'>
                {t('process.inboxSortUrgency')}
              </SelectItem>
            </SelectContent>
          </Select>
          <div className='relative w-64'>
            <MaterialIcon
              name='search'
              size={18}
              className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
            />
            <Input
              value={query}
              placeholder={t('process.inboxSearch')}
              className='h-9 pl-9'
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
      </div>

      <SplitLayout>
        <SplitListPanel>
          <SplitListHeader
            title={t('process.inboxListTitle')}
            extra={listSortLabel}
          />
          <SplitListBody>
            {pendingQuery.isPending ? (
              <div className='p-4'>
                <BlockSkeleton rows={5} />
              </div>
            ) : filtered.length === 0 ? (
              <div className='p-4'>
                <EmptyPanel
                  dense
                  icon='inbox'
                  title={t('process.inboxEmpty')}
                  description={t('process.inboxEmptyHint')}
                />
              </div>
            ) : (
              filtered.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  active={selected?.id === task.id}
                  onSelect={() => {
                    setSelectedId(task.id)
                    setComment('')
                  }}
                />
              ))
            )}
          </SplitListBody>
        </SplitListPanel>

        <SplitMain>
          {selected ? (
            <TaskDetail
              task={selected}
              detail={detailQuery.data}
              definition={definitionQuery.data}
              loading={detailQuery.isLoading || definitionQuery.isLoading}
              comment={comment}
              busy={busy}
              locale={i18n.language}
              onComment={setComment}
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
              onOpenModel={() => setModelOpen(true)}
            />
          ) : (
            <EmptyPanel
              icon='inbox'
              title={t('process.inboxNone')}
              description={t('process.inboxNoneHint')}
            />
          )}
        </SplitMain>
      </SplitLayout>

      <Dialog
        open={modelOpen}
        onClose={() => setModelOpen(false)}
        title={t('process.archivedViewModel')}
        className='max-w-lg'
      >
        <ProcessFlowPreview
          dsl={definitionQuery.data?.dsl}
          variant='start'
          startPhase='view'
          formTitle={
            detailQuery.data?.formTitle ||
            selected?.formTitle ||
            definitionQuery.data?.title ||
            undefined
          }
          applicant={
            detailQuery.data?.starterNickname || selected?.starterNickname
              ? {
                  name:
                    detailQuery.data?.starterNickname ||
                    selected?.starterNickname,
                }
              : undefined
          }
          users={catalogQuery.data?.users ?? []}
          roles={catalogQuery.data?.roles ?? []}
          departments={departmentsQuery.data ?? []}
          formValues={modelFormValues}
          emptyText={t('process.startLoadingDetail')}
        />
      </Dialog>

      <Dialog
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title={t('process.inboxTransfer')}
        description={t('process.inboxTransferHint')}
        footer={
          <>
            <Button variant='outline' onClick={() => setTransferOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              disabled={transferMutation.isPending || !transferTarget.trim()}
              onClick={() => transferMutation.mutate()}
            >
              {t('process.inboxTransferConfirm')}
            </Button>
          </>
        }
      >
        <div className='space-y-3'>
          <UserAssigneePicker
            users={pickerUsers}
            departments={pickerDepartments}
            value={transferTarget}
            onChange={setTransferTarget}
            placeholder={t('process.inboxTransferPick')}
          />
          <Textarea
            value={transferComment}
            onChange={(event) => setTransferComment(event.target.value)}
            placeholder={t('process.inboxTransferComment')}
            rows={3}
          />
        </div>
      </Dialog>

      <Dialog
        open={ccOpen}
        onClose={() => setCcOpen(false)}
        title={t('process.inboxCc')}
        footer={
          <>
            <Button variant='outline' onClick={() => setCcOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              disabled={ccMutation.isPending || !ccTargets.trim()}
              onClick={() => ccMutation.mutate()}
            >
              {t('process.inboxCcSend')}
            </Button>
          </>
        }
      >
        <div className='space-y-3'>
          <UserAssigneePicker
            users={pickerUsers}
            departments={pickerDepartments}
            value={ccTargets}
            multiple
            onChange={setCcTargets}
            placeholder={t('process.inboxCcPick')}
          />
          <Textarea
            value={ccComment}
            onChange={(event) => setCcComment(event.target.value)}
            placeholder={t('process.inboxCcComment')}
            rows={3}
          />
        </div>
      </Dialog>

      <Dialog
        open={addSignOpen}
        onClose={() => setAddSignOpen(false)}
        title={t('process.inboxAddSign')}
        footer={
          <>
            <Button variant='outline' onClick={() => setAddSignOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              disabled={addSignMutation.isPending || !addSignTargets.trim()}
              onClick={() => addSignMutation.mutate()}
            >
              {t('process.inboxAddSignConfirm')}
            </Button>
          </>
        }
      >
        <div className='space-y-3'>
          <UserAssigneePicker
            users={pickerUsers}
            departments={pickerDepartments}
            value={addSignTargets}
            multiple
            onChange={setAddSignTargets}
            placeholder={t('process.inboxAddSignPick')}
          />
          <Textarea
            value={addSignComment}
            onChange={(event) => setAddSignComment(event.target.value)}
            placeholder={t('process.inboxAddSignComment')}
            rows={3}
          />
        </div>
      </Dialog>
    </div>
  )
}

function TaskRow({
  task,
  active,
  onSelect,
}: {
  task: FlowTask
  active: boolean
  onSelect: () => void
}) {
  const { t } = useTranslation()
  const urgency = normalizeUrgency(task.urgency)
  const stay = formatStayDuration(task.createTime)
  return (
    <button
      type='button'
      onClick={onSelect}
      className={splitListItemClass(active)}
    >
      <div className='mb-1.5 flex items-start justify-between gap-2'>
        <span className='line-clamp-1 font-body-md-medium text-foreground-light'>
          {taskDisplayTitle(task)}
        </span>
        {task.taskKind === 'CC' ? (
          <span className='inline-flex shrink-0 items-center rounded-md bg-status-info-bg-light px-2 py-0.5 font-label-sm text-status-info'>
            {t('process.inboxCcBadge')}
          </span>
        ) : (
          <UrgencyBadge urgency={urgency} />
        )}
      </div>
      <div className='mb-2.5 flex items-center gap-2 font-body-sm text-foreground-muted-light'>
        <span className='rounded border border-border-light bg-surface-light px-1.5 py-0.5 font-label-sm'>
          {task.category || task.defTitle || t('process.startUncategorized')}
        </span>
        <span>·</span>
        <span>
          {t('process.archivedStarter', {
            name: task.starterNickname || t('common.dash'),
          })}
        </span>
      </div>
      <div className='flex items-center justify-between font-label-sm text-foreground-muted-light'>
        <span className='inline-flex items-center gap-1'>
          <MaterialIcon name='schedule' size={14} />
          {t('process.inboxStayed', { duration: stay || t('common.dash') })}
        </span>
        <span>{t('process.inboxCurrentNode', { node: task.nodeName })}</span>
      </div>
    </button>
  )
}

function TaskDetail({
  task,
  detail,
  definition,
  loading,
  comment,
  busy,
  locale,
  onComment,
  onApprove,
  onReject,
  onTransfer,
  onCc,
  onAddSign,
  onReadCc,
  onOpenModel,
}: {
  task: FlowTask
  detail?: FlowInstanceDetail
  definition?: FlowDefinitionDetail
  loading: boolean
  comment: string
  busy: boolean
  locale: string
  onComment: (value: string) => void
  onApprove: () => void
  onReject: () => void
  onTransfer: () => void
  onCc: () => void
  onAddSign: () => void
  onReadCc: () => void
  onOpenModel: () => void
}) {
  const { t } = useTranslation()
  const schema = parseFormSchema(definition?.formSchemaJson)
  const attachments = extractAttachments(
    detail?.formJson,
    detail?.formFields,
    schema
  )
  const urgency = normalizeUrgency(detail?.urgency || task.urgency)
  const title = detail?.formTitle || taskDisplayTitle(task)
  const isCc = task.taskKind === 'CC'
  const timeline = [...(detail?.timeline ?? [])].reverse()
  const timelineCodes = new Set(
    (detail?.timeline ?? []).map((item) => item.nodeCode)
  )
  const upcoming = (definition?.dsl.nodes ?? []).filter(
    (node) =>
      (node.type === 'APPROVE' || node.type === 'CC') &&
      !timelineCodes.has(node.code)
  )
  const startedAt = detail?.startedAt || task.startedAt || undefined
  const bizNo = detail?.bizNo || task.bizNo || t('common.dash')

  return (
    <div className='flex min-h-[680px] flex-col overflow-hidden rounded-lg border border-border-light bg-surface-light'>
      <div className='border-b border-border-light p-6'>
        <div className='flex flex-wrap items-start justify-between gap-4'>
          <div className='flex flex-col gap-2'>
            <div className='flex flex-wrap items-center gap-2.5'>
              {isCc ? (
                <span className='inline-flex shrink-0 items-center rounded-md bg-status-info-bg-light px-2 py-0.5 font-label-sm text-status-info'>
                  {t('process.inboxCcPending')}
                </span>
              ) : (
                <span className='inline-flex shrink-0 items-center gap-1 rounded-md bg-secondary-fixed px-2 py-0.5 font-label-sm text-secondary'>
                  <span className='size-1.5 animate-pulse rounded-full bg-secondary' />
                  {t('process.inboxPending')}
                </span>
              )}
              <span className='rounded border border-border-light bg-surface-muted-light px-2 py-0.5 font-code-sm text-foreground-muted-light'>
                {t('process.inboxNo', { no: bizNo })}
              </span>
              <UrgencyBadge urgency={urgency} />
            </div>
            <h2 className='font-headline-md text-foreground-light'>{title}</h2>
          </div>
          <div className='flex flex-col items-end gap-1 text-right'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('process.inboxStartedLabel')}
            </span>
            <span className='font-code-sm font-medium text-foreground-light'>
              {formatDateTime(startedAt, locale)}
            </span>
          </div>
        </div>
      </div>

      <div className='flex flex-col gap-7 p-6'>
        <div className='flex flex-col gap-4'>
          <h3 className='flex items-center gap-2 font-headline-sm text-foreground-light'>
            <MaterialIcon
              name='description'
              size={18}
              className='text-foreground-muted-light'
            />
            {t('process.inboxFormTitle')}
          </h3>
          <ProcessReadonlyForm
            formJson={detail?.formJson}
            formFields={detail?.formFields}
            schema={schema}
            loading={loading}
            hideFileFields
          />
        </div>

        <div className='flex flex-col gap-3'>
          <div className='flex items-center justify-between'>
            <h3 className='flex items-center gap-2 font-headline-sm text-foreground-light'>
              <MaterialIcon
                name='attach_file'
                size={18}
                className='text-foreground-muted-light'
              />
              {t('process.inboxAttachments')}
            </h3>
            <span className='inline-flex items-center gap-1 font-label-sm text-foreground-muted-light'>
              <MaterialIcon name='zoom_in' size={15} />
              {t('process.archivedZoomHint')}
            </span>
          </div>
          <ProcessAttachmentGallery attachments={attachments} />
        </div>

        <div className='flex flex-col gap-4'>
          <h3 className='flex items-center gap-2 font-headline-sm text-foreground-light'>
            <MaterialIcon
              name='timeline'
              size={18}
              className='text-foreground-muted-light'
            />
            {t('process.inboxTimeline')}
          </h3>
          {loading ? (
            <BlockSkeleton rows={4} className='p-0' />
          ) : (
            <div className='relative flex flex-col gap-5 pl-6 before:absolute before:top-2 before:bottom-2 before:left-[9px] before:w-px before:bg-border-light'>
              {upcoming.map((node) => (
                <div
                  key={node.code}
                  className='relative flex flex-col gap-1 opacity-70'
                >
                  <span className='absolute top-1 -left-6 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-border-light bg-surface-muted-light'>
                    <span className='h-2 w-2 rounded-full bg-foreground-muted-light' />
                  </span>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='flex items-center gap-2'>
                      <span className='font-body-md-medium text-foreground-muted-light'>
                        {node.name}
                      </span>
                      <span className='rounded border border-border-light bg-surface-muted-light px-2 py-0.5 font-label-sm text-foreground-muted-light'>
                        {t('process.inboxUpcoming')}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
              {timeline.map((step, index) => {
                const kind = timelineStepKind(step)
                const current = step.id === task.id
                const pendingOther =
                  !current && step.status === 'PENDING' && kind !== 'cc'
                const waiting = current && kind !== 'cc'
                return (
                  <div
                    key={step.id || `${step.nodeCode}-${index}`}
                    className='relative flex flex-col gap-1'
                  >
                    <span
                      className={cn(
                        'absolute top-1 -left-6 flex h-[18px] w-[18px] items-center justify-center rounded-full border',
                        current || pendingOther
                          ? 'border-secondary bg-secondary-fixed'
                          : step.status === 'REJECTED'
                            ? 'border-status-destructive bg-status-destructive-bg-light'
                            : 'border-secondary bg-surface-light'
                      )}
                    >
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          current || pendingOther
                            ? 'bg-secondary'
                            : step.status === 'REJECTED'
                              ? 'bg-status-destructive'
                              : 'bg-secondary'
                        )}
                      />
                    </span>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <span className='font-body-md-medium text-foreground-light'>
                          {step.assigneeNickname ||
                            step.nodeName ||
                            t('common.dash')}
                        </span>
                        {step.nodeName && step.assigneeNickname ? (
                          <span className='font-label-sm text-foreground-muted-light'>
                            {step.nodeName}
                          </span>
                        ) : null}
                        {kind === 'addSign' ? (
                          <span className='rounded border border-border-light bg-surface-muted-light px-2 py-0.5 font-label-sm text-foreground-muted-light'>
                            {t('process.inboxAddSign')}
                          </span>
                        ) : null}
                        {kind === 'cc' ? (
                          <span className='rounded border border-border-light bg-surface-muted-light px-2 py-0.5 font-label-sm text-foreground-muted-light'>
                            {t('process.inboxCcBadge')}
                          </span>
                        ) : null}
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 font-label-sm',
                            current || pendingOther
                              ? 'bg-secondary-fixed text-secondary'
                              : step.status === 'REJECTED'
                                ? 'bg-status-destructive-bg-light text-status-destructive'
                                : 'bg-status-info-bg-light text-status-info'
                          )}
                        >
                          {kind === 'cc'
                            ? step.status === 'CC_READ'
                              ? t('process.inboxCcReadBadge')
                              : step.status === 'CC_CANCELLED'
                                ? t('process.inboxCcCancelled')
                                : t('process.inboxCcPending')
                            : kind === 'transfer'
                              ? t('process.inboxTransferred')
                              : current
                                ? t('process.inboxCurrentTodo')
                                : pendingOther
                                  ? t('process.inboxPending')
                                  : step.status === 'REJECTED'
                                    ? t('process.inboxReject')
                                    : t('process.archivedAgree')}
                        </span>
                      </div>
                      <span
                        className={cn(
                          'font-code-sm',
                          current || pendingOther
                            ? 'font-medium text-status-warning'
                            : 'text-foreground-muted-light'
                        )}
                      >
                        {waiting || pendingOther
                          ? t('process.inboxStayed', {
                              duration: formatStayDuration(step.createTime),
                            })
                          : formatDateTime(
                              step.completedAt || step.createTime,
                              locale
                            )}
                      </span>
                    </div>
                    {waiting ? (
                      <p className='font-body-sm text-foreground-muted-light'>
                        {t('process.inboxWaitYou')}
                      </p>
                    ) : pendingOther ? (
                      <p className='font-body-sm text-foreground-muted-light'>
                        {t('process.inboxPending')}
                        {step.commentText ? ` · ${step.commentText}` : ''}
                      </p>
                    ) : step.commentText ? (
                      <div className='mt-1 rounded-md border border-border-light bg-surface-muted-light p-2.5 font-body-sm text-foreground-light'>
                        {t('process.archivedComment', {
                          comment: step.commentText,
                        })}
                      </div>
                    ) : kind === 'cc' ? (
                      <p className='font-body-sm text-foreground-muted-light'>
                        {t('process.inboxCcHint')}
                      </p>
                    ) : (
                      <p className='font-body-sm text-foreground-muted-light'>
                        {t('process.inboxNodeDone')}
                      </p>
                    )}
                  </div>
                )
              })}
              <div className='relative flex flex-col gap-1'>
                <span className='absolute top-1 -left-6 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-border-light bg-surface-muted-light'>
                  <span className='h-2 w-2 rounded-full bg-foreground-muted-light' />
                </span>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='flex items-center gap-2'>
                    <span className='font-body-md-medium text-foreground-light'>
                      {detail?.starterNickname ||
                        task.starterNickname ||
                        t('common.dash')}
                    </span>
                    <span className='rounded border border-border-light bg-surface-muted-light px-2 py-0.5 font-label-sm text-foreground-muted-light'>
                      {t('process.archivedStarted')}
                    </span>
                  </div>
                  <span className='font-code-sm text-foreground-muted-light'>
                    {formatDateTime(startedAt, locale)}
                  </span>
                </div>
                <p className='font-body-sm text-foreground-muted-light'>
                  {t('process.archivedStartHint', {
                    title,
                    count: attachments.length,
                  })}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className='mt-auto space-y-3 border-t border-border-light bg-surface-muted-light px-6 py-4'>
        {isCc ? (
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('process.inboxCcHint')}
            </p>
            <div className='flex items-center gap-2.5'>
              <Button variant='outline' onClick={onOpenModel}>
                <MaterialIcon name='schema' size={18} />
                {t('process.archivedViewModel')}
              </Button>
              {task.status === 'CC_UNREAD' ? (
                <Button disabled={busy} onClick={onReadCc}>
                  {t('process.inboxMarkRead')}
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            <Textarea
              value={comment}
              onChange={(event) => onComment(event.target.value)}
              placeholder={t('process.inboxCommentPlaceholder')}
              rows={2}
              className='resize-none bg-surface-light'
            />
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <div className='flex flex-wrap items-center gap-2'>
                <Button variant='outline' disabled={busy} onClick={onTransfer}>
                  <MaterialIcon name='forward' size={18} />
                  {t('process.inboxTransfer')}
                </Button>
                <Button variant='outline' disabled={busy} onClick={onAddSign}>
                  {t('process.inboxAddSign')}
                </Button>
                <Button variant='outline' disabled={busy} onClick={onCc}>
                  {t('process.inboxCc')}
                </Button>
                <Button variant='outline' onClick={onOpenModel}>
                  <MaterialIcon name='schema' size={18} />
                  {t('process.archivedViewModel')}
                </Button>
              </div>
              <div className='flex items-center gap-3'>
                <Button
                  variant='outline'
                  disabled={busy}
                  onClick={onReject}
                  className='border-status-destructive/30 bg-status-destructive-bg-light text-status-destructive hover:bg-status-destructive hover:text-white'
                >
                  <MaterialIcon name='close' size={18} />
                  {t('process.inboxReject')}
                </Button>
                <Button disabled={busy} onClick={onApprove}>
                  <MaterialIcon name='check' size={18} />
                  {t('process.inboxApprove')}
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function UrgencyBadge({ urgency }: { urgency: UrgencyCode }) {
  const { t } = useTranslation()
  if (urgency === 'URGENT') {
    return (
      <span className='inline-flex shrink-0 items-center gap-1 rounded-md bg-status-destructive-bg-light px-2 py-0.5 font-label-sm text-status-destructive'>
        <span className='size-1.5 rounded-full bg-status-destructive' />
        {t('process.startUrgencyUrgent')}
      </span>
    )
  }
  if (urgency === 'IMPORTANT') {
    return (
      <span className='inline-flex shrink-0 items-center gap-1 rounded-md bg-status-warning-bg-light px-2 py-0.5 font-label-sm text-status-warning'>
        <span className='size-1.5 rounded-full bg-status-warning' />
        {t('process.startUrgencyImportant')}
      </span>
    )
  }
  return (
    <span className='inline-flex shrink-0 items-center rounded-md bg-surface-subtle-light px-2 py-0.5 font-label-sm text-foreground-muted-light'>
      {t('process.startUrgencyNormal')}
    </span>
  )
}
