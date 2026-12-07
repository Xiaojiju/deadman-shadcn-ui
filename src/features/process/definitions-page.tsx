import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import i18n from '@/i18n'
import { toast } from 'sonner'
import {
  listEnabledDictOptions,
  PROCESS_FLOW_CATEGORY_CODE,
} from '@/api/dictionaries'
import {
  definitionsApi,
  instancesApi,
  type DeprecateStrategy,
  type FlowDefinitionDetail,
  type FlowDefinitionSummary,
  type WorkflowDsl,
  type WorkflowDslMeta,
  type WorkflowDslNode,
} from '@/api/process'
import { profileApi } from '@/api/system'
import { useAuthority } from '@/api/authority'
import { cn, formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AppPagination } from '@/components/business/app-pagination'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { RefreshButton } from '@/components/business/refresh-button'
import { SurfaceCard } from '@/components/business/surface-card'

type StatusFilter = 'ALL' | 'PUBLISHED' | 'DRAFT' | 'DEPRECATED'

const ALL_CATEGORIES = '全部类别'

/** 新建向导的最小草稿：一个部门主管审批节点，保存后再进表单编排。 */
const NEW_FLOW_DSL: WorkflowDsl = {
  meta: {
    title: '未命名流程',
    urgency: 'NORMAL',
    startScopeType: 'ALL',
  },
  nodes: [
    { code: 'start', type: 'START', name: '开始' },
    {
      code: 'approve_1',
      type: 'APPROVE',
      name: '审批',
      assigneeType: 'MANAGER',
      assigneeRef: 'STARTER',
      approveMode: 'SINGLE',
    },
    { code: 'end', type: 'END', name: '结束' },
  ],
  edges: [
    { from: 'start', to: 'approve_1' },
    { from: 'approve_1', to: 'end' },
  ],
}

/**
 * 流程定义与模型列表（一比一还原设计稿）：
 * 统计卡 + 筛选条 + 左侧模型列表 + 右侧详情抽屉。
 */
export function DefinitionsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<StatusFilter>('ALL')
  const [keyword, setKeyword] = useState('')
  const [appliedKeyword, setAppliedKeyword] = useState('')
  const [category, setCategory] = useState<string>(ALL_CATEGORIES)
  const [triggerMode, setTriggerMode] = useState('全部触发模式')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [selectedId, setSelectedId] = useState<string>()
  const [editingId, setEditingId] = useState<string>()
  const [publishTarget, setPublishTarget] = useState<FlowDefinitionSummary>()
  const [versionPick, setVersionPick] = useState<string>()
  const [refreshSpin, setRefreshSpin] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<FlowDefinitionSummary>()
  const [offlineTarget, setOfflineTarget] = useState<FlowDefinitionSummary>()
  const [dense, setDense] = useState(false)

  const categoryDictQuery = useQuery({
    queryKey: ['dict-options', PROCESS_FLOW_CATEGORY_CODE],
    queryFn: () => listEnabledDictOptions(PROCESS_FLOW_CATEGORY_CODE),
    staleTime: 5 * 60_000,
  })

  const definitionsQuery = useQuery({
    queryKey: ['process-definitions', status, appliedKeyword, page, pageSize],
    queryFn: () =>
      definitionsApi.page({
        current: page,
        size: pageSize,
        status: status === 'ALL' ? undefined : status,
        keyword: appliedKeyword.trim() || undefined,
      }),
  })

  /** 顶部统计 + 列表在途笔数，专用聚合接口。 */
  const statsQuery = useQuery({
    queryKey: ['process-definitions-stats'],
    queryFn: () => definitionsApi.stats(),
    staleTime: 30_000,
  })

  const rows = useMemo(() => {
    const records = definitionsQuery.data?.records ?? []
    if (category === ALL_CATEGORIES) return records
    return records.filter((item) => (item.category || '') === category)
  }, [definitionsQuery.data, category])

  useEffect(() => {
    if (selectedId && rows.length > 0 && !rows.some((row) => row.id === selectedId)) {
      setSelectedId(undefined)
    }
  }, [rows, selectedId])

  const selected = rows.find((row) => row.id === selectedId)
  const detailQuery = useQuery({
    queryKey: ['process-definition', selected?.id],
    queryFn: () => definitionsApi.get(selected!.id),
    enabled: Boolean(selected?.id),
    staleTime: 60_000,
  })
  const offlineDetailQuery = useQuery({
    queryKey: ['process-definition', offlineTarget?.id],
    queryFn: () => definitionsApi.get(offlineTarget!.id),
    enabled: Boolean(offlineTarget?.id),
    staleTime: 60_000,
  })
  const selectedDetail = detailQuery.data

  const versionsQuery = useQuery({
    queryKey: ['process-definition-versions', publishTarget?.defKey],
    queryFn: () => definitionsApi.versions(publishTarget!.defKey),
    enabled: Boolean(publishTarget?.defKey),
  })

  const publishMutation = useMutation({
    mutationFn: (id: string) => definitionsApi.publish(id),
    onSuccess: (detail) => {
      toast.success(
        t('process.publishedOk', {
          title: detail.title,
          version: detail.version,
        })
      )
      setPublishTarget(undefined)
      setVersionPick(undefined)
      setPage(1)
      void queryClient.invalidateQueries({ queryKey: ['process-definitions'] })
      void queryClient.invalidateQueries({ queryKey: ['process-definitions-stats'] })
      void queryClient.invalidateQueries({
        queryKey: ['process-definition-versions'],
      })
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  const createDraftMutation = useMutation({
    mutationFn: () => definitionsApi.create(NEW_FLOW_DSL),
    onSuccess: (detail) => {
      void navigate({
        to: '/process/models/form',
        search: { definitionId: detail.id, wizard: 'new' },
      })
    },
    onError: (error: Error) => toast.error(error.message || t('copy.def.createFailed')),
  })

  const publishedCount = Number(statsQuery.data?.published ?? 0)
  const draftCount = Number(statsQuery.data?.draft ?? 0)
  const offlineCount = Number(statsQuery.data?.deprecated ?? 0)
  const totalModels = Number(statsQuery.data?.total ?? 0)
  const activeInstances = Number(statsQuery.data?.runningInstances ?? 0)
  const activeByDefKey = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of statsQuery.data?.runningByDefKey ?? []) {
      map.set(item.defKey, Number(item.count ?? 0))
    }
    return map
  }, [statsQuery.data?.runningByDefKey])

  const total = Number(definitionsQuery.data?.total ?? 0)
  const safeTotal = Number.isFinite(total) ? total : 0
  const draftVersions =
    versionsQuery.data?.filter((item) => item.status === 'DRAFT') ?? []
  const selectedVersionId = pickDraftId(
    versionsQuery.data,
    versionPick,
    publishTarget
  )

  function applyKeyword() {
    setAppliedKeyword(keyword.trim())
    setPage(1)
  }

  function resetFilters() {
    setKeyword('')
    setAppliedKeyword('')
    setStatus('ALL')
    setCategory(ALL_CATEGORIES)
    setTriggerMode('全部触发模式')
    setPage(1)
  }

  function openWorkbench(definitionId?: string, mode?: 'view' | 'edit') {
    void navigate({
      to: '/process/models/workbench',
      search: { definitionId, mode },
    })
  }

  async function openEdit(row: FlowDefinitionSummary) {
    if (row.status === 'DRAFT') {
      openWorkbench(row.id, 'edit')
      return
    }
    setEditingId(row.id)
    try {
      const draft = await definitionsApi.forkDraft(row.id)
      openWorkbench(draft.id, 'edit')
    } catch (error) {
      try {
        const versions = await definitionsApi.versions(row.defKey)
        const existing = versions.find((item) => item.status === 'DRAFT')
        if (existing) {
          toast.message(t('process.forkOpened'))
          openWorkbench(existing.id, 'edit')
          return
        }
      } catch {
        // ignore secondary failure
      }
      toast.error(error instanceof Error ? error.message : t('common.error'))
    } finally {
      setEditingId(undefined)
    }
  }

  const offlineMutation = useMutation({
    mutationFn: (input: { id: string; strategy: DeprecateStrategy }) =>
      definitionsApi.deprecate(input.id, input.strategy),
    onSuccess: (result) => {
      toast.success(
        result.strategy === 'MIGRATE'
          ? t('copy.def.offlineMigrated', {
              count: Number(result.migratedInstanceCount ?? 0),
            })
          : t('copy.def.offlineDone')
      )
      setOfflineTarget(undefined)
      void queryClient.invalidateQueries({ queryKey: ['process-definitions'] })
      void queryClient.invalidateQueries({ queryKey: ['process-definitions-stats'] })
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  const deleteMutation = useMutation({
    mutationFn: (row: FlowDefinitionSummary) => definitionsApi.remove(row.id),
    onSuccess: () => {
      toast.success(t('copy.def.deleted'))
      setDeleteTarget(undefined)
      setSelectedId(undefined)
      void queryClient.invalidateQueries({ queryKey: ['process-definitions'] })
      void queryClient.invalidateQueries({ queryKey: ['process-definitions-stats'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  function openPublish(row: FlowDefinitionSummary) {
    setVersionPick(row.status === 'DRAFT' ? row.id : undefined)
    setPublishTarget(row)
  }

  function closePublish() {
    if (publishMutation.isPending) return
    setPublishTarget(undefined)
    setVersionPick(undefined)
  }

  async function refreshAll() {
    setRefreshSpin(true)
    await Promise.all([definitionsQuery.refetch(), statsQuery.refetch()])
    window.setTimeout(() => setRefreshSpin(false), 600)
  }

  return (
    <div className='flex w-full flex-col gap-6 pb-16'>
      {/* 标题区 */}
      <div className='flex flex-col justify-between gap-4 md:flex-row md:items-end'>
        <div className='flex flex-col gap-1.5'>
          <div className='flex items-center gap-2 font-label-sm text-foreground-muted-light'>
            <span>{t('copy.def.workspace')}</span>
            <span>/</span>
            <span>{t('copy.def.center')}</span>
            <span>/</span>
            <span className='font-body-md-medium text-on-surface'>
              {t('copy.def.title')}
            </span>
          </div>
          <div className='flex items-center gap-3'>
            <h1 className='font-headline-lg tracking-tight text-on-surface'>
              {t('copy.def.title')}
            </h1>
            <span className='rounded-full bg-surface-container-high px-2.5 py-0.5 font-code-sm font-medium text-secondary'>
              BPMN 2.0 Engine
            </span>
          </div>
          <p className='max-w-3xl font-body-sm leading-relaxed text-foreground-muted-light'>
            {t('copy.def.subtitle')}
          </p>
        </div>
        <div className='flex shrink-0 items-center gap-2.5'>
          <RefreshButton
            spinning={refreshSpin}
            onClick={() => void refreshAll()}
          />
          <Button
            className='h-9 bg-secondary text-on-secondary hover:bg-secondary-container'
            disabled={createDraftMutation.isPending}
            onClick={() => createDraftMutation.mutate()}
          >
            <MaterialIcon name='add' size={18} />
            {t('copy.def.new')}
          </Button>
        </div>
      </div>

      {/* 统计四卡 */}
      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <StatCard
          title={t('copy.def.totalTitle')}
          glyph='account_tree'
          glyphClass='bg-surface-container-low text-secondary'
          value={formatNumber(totalModels)}
          unit={t('copy.def.totalUnit')}
          footer={
            <>
              <span className='font-medium text-status-success'>
                {t('copy.def.published', { count: publishedCount })}
              </span>
              <span>·</span>
              <span className='font-medium text-secondary'>
                {t('copy.def.drafting', { count: draftCount })}
              </span>
              <span>·</span>
              <span>{t('copy.def.offlineCount', { count: offlineCount })}</span>
            </>
          }
        />
        <StatCard
          title={t('copy.def.activeTitle')}
          glyph='sync'
          glyphClass='bg-status-info-bg-light text-status-info'
          value={formatNumber(activeInstances)}
          unit={t('copy.def.activeUnit')}
          footer={
            <span className='inline-flex items-center gap-1.5 text-status-success'>
              <MaterialIcon name='trending_up' size={15} />
              <span className='font-code-sm font-medium'>{t('copy.def.live')}</span>
              <span className='text-foreground-muted-light'>{t('copy.def.fromInstances')}</span>
            </span>
          }
        />
        <StatCard
          title={t('copy.def.durationTitle')}
          glyph='timer'
          glyphClass='bg-status-success-bg-light text-status-success'
          value='—'
          unit={t('copy.def.durationUnit')}
          footer={
            <span className='inline-flex items-center gap-1.5 text-foreground-muted-light'>
              <MaterialIcon name='info' size={15} />
              {t('copy.def.durationHint')}
            </span>
          }
        />
        <StatCard
          title={t('copy.def.blockTitle')}
          glyph='verified_user'
          glyphClass='bg-status-warning-bg-light text-status-warning'
          value='0.00%'
          unit={t('copy.def.blockUnit')}
          footer={
            <span className='flex w-full items-center gap-1.5'>
              <span className='h-2 w-2 rounded-full bg-status-success' />
              {t('copy.def.healthy')}
              <span className='ml-auto font-code-sm text-[11px]'>Zero Panic</span>
            </span>
          }
        />
      </div>

      {/* 筛选条 */}
      <SurfaceCard className='flex flex-col justify-between gap-3 p-3.5 shadow-sm lg:flex-row lg:items-center'>
        <div className='flex flex-1 flex-wrap items-center gap-2.5'>
          <div className='relative w-full sm:w-72'>
            <MaterialIcon
              name='search'
              size={18}
              className='pointer-events-none absolute top-2 left-2.5 text-foreground-muted-light'
            />
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') applyKeyword()
              }}
              placeholder={t('copy.def.search')}
              className='h-8 border-0 bg-surface-container-low pl-8 shadow-none focus-visible:ring-1 focus-visible:ring-secondary'
            />
          </div>
          <Select
            value={category}
            onValueChange={(value) => setCategory(value ?? ALL_CATEGORIES)}
          >
            <SelectTrigger className='h-8 w-[200px] border-0 bg-surface-container-low shadow-none'>
              <SelectValue placeholder={t('copy.def.allCategories')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_CATEGORIES}>{t('copy.def.allCategoriesFull')}</SelectItem>
              {(categoryDictQuery.data ?? []).map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
              {category !== ALL_CATEGORIES &&
              !(categoryDictQuery.data ?? []).some((item) => item.value === category) ? (
                <SelectItem value={category}>{category}</SelectItem>
              ) : null}
            </SelectContent>
          </Select>
          <div className='flex items-center rounded-md bg-surface-container-low p-0.5'>
            {(
              [
                ['ALL', t('copy.status.all')],
                ['PUBLISHED', t('copy.status.running')],
                ['DRAFT', t('copy.status.draft')],
                ['DEPRECATED', t('copy.status.offline')],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type='button'
                onClick={() => {
                  setStatus(value)
                  setPage(1)
                }}
                className={cn(
                  'rounded px-2.5 py-1 font-label-sm text-[12px] transition-colors',
                  status === value
                    ? 'bg-surface-container-lowest font-medium text-on-surface shadow-xs'
                    : 'text-foreground-muted-light hover:text-on-surface'
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Select
            value={triggerMode}
            onValueChange={(value) => setTriggerMode(value ?? '全部触发模式')}
          >
            <SelectTrigger className='h-8 w-[200px] border-0 bg-surface-container-low shadow-none'>
              <SelectValue placeholder={t('copy.def.allTriggers')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='全部触发模式'>{t('copy.def.allTriggers')}</SelectItem>
              <SelectItem value='Manual'>{t('copy.def.manual')}</SelectItem>
              <SelectItem value='Cron'>{t('copy.def.cron')}</SelectItem>
              <SelectItem value='Webhook'>Webhook 事件驱动</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className='flex items-center gap-2 self-end lg:self-center'>
          <Button variant='ghost' size='sm' className='h-8' onClick={resetFilters}>
            <MaterialIcon name='restart_alt' size={16} />
            重置
          </Button>
          <Button
            variant='ghost'
            size='sm'
            className='h-8'
            onClick={applyKeyword}
          >
            <MaterialIcon name='filter_list' size={16} />
            高级过滤
          </Button>
        </div>
      </SurfaceCard>

      {/* 列表 + 详情：列表 8 列，抽屉 4 列 */}
      <div className='grid grid-cols-1 items-start gap-6 xl:grid-cols-12'>
        <SurfaceCard className='flex flex-col shadow-sm xl:col-span-8'>
          <div className='flex items-center justify-between border-b border-surface-container bg-surface-container-low/50 px-4 py-3'>
            <div className='flex items-center gap-2'>
              <span className='font-body-md-medium text-on-surface'>
                流程定义模型列表
              </span>
              <span className='rounded bg-surface-container px-2 py-0.5 font-code-sm text-[12px] text-foreground-muted-light'>
                {safeTotal} 项已筛选
              </span>
            </div>
            <div className='flex items-center gap-2'>
              <button
                type='button'
                title={t('copy.def.columns')}
                aria-pressed={!dense}
                onClick={() => setDense(false)}
                className={cn(
                  'rounded p-1 text-foreground-muted-light transition-colors hover:bg-surface-container hover:text-on-surface',
                  !dense && 'text-on-surface'
                )}
              >
                <MaterialIcon name='view_column' size={18} />
              </button>
              <button
                type='button'
                title={t('copy.def.compact')}
                aria-pressed={dense}
                onClick={() => setDense((value) => !value)}
                className={cn(
                  'rounded p-1 text-foreground-muted-light transition-colors hover:bg-surface-container hover:text-on-surface',
                  dense && 'text-secondary'
                )}
              >
                <MaterialIcon name='density_medium' size={18} />
              </button>
            </div>
          </div>

          <div className='divide-y divide-surface-container'>
            {definitionsQuery.isPending ? (
              <p className='px-4 py-10 font-body-sm text-foreground-muted-light'>
                加载中…
              </p>
            ) : definitionsQuery.isError ? (
              <EmptyPanel
                icon='error'
                title={t('copy.def.loadFailed')}
                description={
                  definitionsQuery.error instanceof Error
                    ? definitionsQuery.error.message
                    : undefined
                }
                action={
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => void definitionsQuery.refetch()}
                  >
                    重试
                  </Button>
                }
              />
            ) : rows.length === 0 ? (
              <EmptyPanel
                icon='account_tree'
                title={t('copy.def.empty')}
                description={t('copy.def.emptyHint')}
                action={
                  <Button
                    disabled={createDraftMutation.isPending}
                    onClick={() => createDraftMutation.mutate()}
                  >
                    新建流程模型
                  </Button>
                }
              />
            ) : (
              rows.map((row) => {
                const active = selected?.id === row.id
                const detail = active ? selectedDetail : undefined
                const nodes = detail?.dsl?.nodes ?? []
                const activeCount = activeByDefKey.get(row.defKey) ?? 0
                return (
                  <DefinitionListCard
                    key={row.id}
                    row={row}
                    nodes={nodes}
                    meta={detail?.dsl?.meta}
                    topologyPending={active && detailQuery.isPending}
                    active={active}
                    activeCount={activeCount}
                    editing={editingId === row.id}
                    dense={dense}
                    locale={i18n.language}
                    onSelect={() => setSelectedId(row.id)}
                    onDesign={() => void openEdit(row)}
                    onVersions={() => openPublish(row)}
                    onView={() => openWorkbench(row.id, 'view')}
                    onForm={() =>
                      void navigate({
                        to: '/process/models/form',
                        search: { definitionId: row.id },
                      })
                    }
                    onDelete={() => setDeleteTarget(row)}
                    onOffline={() => setOfflineTarget(row)}
                    deleting={deleteMutation.isPending && deleteTarget?.id === row.id}
                  />
                )
              })
            )}
          </div>

          {!definitionsQuery.isPending && !definitionsQuery.isError ? (
            <AppPagination
              className='border-surface-container'
              page={page}
              pageSize={pageSize}
              total={safeTotal}
              pageSizeOptions={[5, 10, 20, 50]}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setPage(1)
              }}
            />
          ) : null}
        </SurfaceCard>

        <DetailPanel
          row={selected}
          detail={selectedDetail}
          activeCount={selected ? activeByDefKey.get(selected.defKey) ?? 0 : 0}
          onEnterCanvas={() => {
            if (!selected) return
            if (selected.status === 'DRAFT') openWorkbench(selected.id, 'edit')
            else void openEdit(selected)
          }}
          onForm={() => {
            if (!selected) return
            void navigate({
              to: '/process/models/form',
              search: { definitionId: selected.id },
            })
          }}
          onPublish={() => selected && openPublish(selected)}
          onView={() => selected && openWorkbench(selected.id, 'view')}
          onOffline={() => selected && setOfflineTarget(selected)}
        />
      </div>

      <OfflineDefinitionDialog
        row={offlineTarget}
        formTitle={formTitleOf(offlineDetailQuery.data?.formSchemaJson)}
        pending={offlineMutation.isPending}
        onClose={() => {
          if (!offlineMutation.isPending) setOfflineTarget(undefined)
        }}
        onConfirm={(strategy) => {
          if (offlineTarget) {
            offlineMutation.mutate({ id: offlineTarget.id, strategy })
          }
        }}
      />

      <DeleteDefinitionDialog
        row={deleteTarget}
        activeCount={deleteTarget ? activeByDefKey.get(deleteTarget.defKey) ?? 0 : 0}
        pending={deleteMutation.isPending}
        onClose={() => {
          if (!deleteMutation.isPending) setDeleteTarget(undefined)
        }}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget)
        }}
      />

      <Dialog
        open={Boolean(publishTarget)}
        onClose={closePublish}
        title={t('copy.def.publishTitle')}
        description={
          publishTarget
            ? `${publishTarget.title} · ${publishTarget.defKey}`
            : undefined
        }
        className='max-w-lg'
        footer={
          <>
            <Button
              variant='outline'
              onClick={closePublish}
              disabled={publishMutation.isPending}
            >
              取消
            </Button>
            <Button
              isLoading={publishMutation.isPending}
              disabled={!selectedVersionId || draftVersions.length === 0}
              onClick={() => {
                if (selectedVersionId) publishMutation.mutate(selectedVersionId)
              }}
            >
              确认发布
            </Button>
          </>
        }
      >
        <p className='mb-3 font-body-sm text-foreground-muted-light'>
          仅草稿可发布；发布后将覆盖当前生效版本，历史版本保留为已下线。
        </p>
        {versionsQuery.isPending ? (
          <p className='font-body-sm text-foreground-muted-light'>{t('copy.def.loading')}</p>
        ) : (versionsQuery.data?.length ?? 0) === 0 ? (
          <EmptyPanel dense icon='history' title={t('copy.def.noVersions')} />
        ) : (
          <RadioGroup
            value={selectedVersionId ?? ''}
            onValueChange={setVersionPick}
            className='gap-2'
          >
            {versionsQuery.data?.map((item) => {
              const draft = item.status === 'DRAFT'
              return (
                <label
                  key={item.id}
                  className='flex items-start gap-3 rounded-lg border border-border-light px-3 py-2.5 has-disabled:opacity-60'
                >
                  <RadioGroupItem
                    value={item.id}
                    disabled={!draft}
                    className='mt-0.5'
                  />
                  <span className='min-w-0 flex-1'>
                    <span className='flex flex-wrap items-center gap-2'>
                      <span className='font-body-md-medium'>
                        {versionBadge(item)}
                      </span>
                      <span className='font-label-sm text-foreground-muted-light'>
                        {statusLabel(item.status)}
                      </span>
                    </span>
                    <span className='mt-1 block font-label-sm text-foreground-muted-light'>
                      更新时间：
                      {formatDateTime(item.updateTime, i18n.language) || '—'}
                    </span>
                  </span>
                </label>
              )
            })}
          </RadioGroup>
        )}
      </Dialog>
    </div>
  )
}

function StatCard({
  title,
  glyph,
  glyphClass,
  value,
  unit,
  footer,
}: {
  title: string
  glyph: string
  glyphClass: string
  value: string
  unit: string
  footer: ReactNode
}) {
  return (
    <div className='relative flex flex-col justify-between gap-3 overflow-hidden rounded-lg bg-surface-container-lowest p-4 shadow-sm'>
      <div className='flex items-center justify-between'>
        <span className='font-label-sm text-foreground-muted-light'>{title}</span>
        <span
          className={cn(
            'flex items-center justify-center rounded-md p-1.5',
            glyphClass
          )}
        >
          <MaterialIcon name={glyph} size={18} />
        </span>
      </div>
      <div className='flex items-baseline gap-2'>
        <span className='font-headline-lg font-bold font-code-sm text-on-surface'>
          {value}
        </span>
        <span className='font-label-sm text-foreground-muted-light'>{unit}</span>
      </div>
      <div className='flex items-center gap-2 border-t border-surface-container pt-1 font-body-sm text-[12px] text-foreground-muted-light'>
        {footer}
      </div>
    </div>
  )
}

function DefinitionListCard({
  row,
  nodes,
  meta,
  topologyPending,
  active,
  activeCount,
  editing,
  dense,
  locale,
  onSelect,
  onDesign,
  onVersions,
  onView,
  onForm,
  onDelete,
  onOffline,
  deleting,
}: {
  row: FlowDefinitionSummary
  nodes: WorkflowDslNode[]
  meta?: WorkflowDslMeta
  topologyPending: boolean
  active: boolean
  activeCount: number
  editing: boolean
  dense: boolean
  locale: string
  onSelect: () => void
  onDesign: () => void
  onVersions: () => void
  onView: () => void
  onForm: () => void
  onDelete: () => void
  onOffline: () => void
  deleting?: boolean
}) {
  const deprecated = row.status === 'DEPRECATED'
  const draft = row.status === 'DRAFT'
  const published = row.status === 'PUBLISHED'
  const scope = startScopeHint(meta, row.category)
  const sla = slaCaption(nodes, draft, deprecated)
  const stages = nodes.filter(
    (node) => node.type !== 'START' && node.type !== 'END'
  ).length

  return (
    <div
      role='button'
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onSelect()
      }}
      className={cn(
        'group relative flex cursor-pointer flex-col gap-3 p-4 text-left transition-colors',
        dense && 'gap-2 p-3',
        active
          ? 'bg-surface-container-low/30 hover:bg-surface-container-low/60'
          : 'hover:bg-surface-container-low/40',
        deprecated && 'opacity-80 hover:opacity-100'
      )}
    >
      {active ? (
        <span className='absolute top-0 bottom-0 left-0 w-1 rounded-r bg-secondary' />
      ) : null}
      <div className='flex items-start justify-between gap-4'>
        <div className='flex min-w-0 flex-col gap-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <span
              className={cn(
                'font-body-md-medium font-semibold text-on-surface transition-colors group-hover:text-secondary',
                deprecated && 'text-foreground-muted-light'
              )}
            >
              {row.title}
            </span>
            {row.category ? (
              <span
                className={cn(
                  'rounded bg-surface-container px-2 py-0.5 font-label-sm text-[11px] font-medium',
                  active ? 'text-secondary' : 'text-foreground-muted-light'
                )}
              >
                {row.category}
              </span>
            ) : null}
            <span className='rounded bg-surface-container-highest/60 px-1.5 font-code-sm text-[11px] text-foreground-muted-light'>
              {row.defKey}
            </span>
            <span
              className={cn(
                'rounded bg-surface-container-high px-1.5 font-code-sm text-[11px] font-medium',
                draft ? 'text-secondary' : 'text-on-surface'
              )}
            >
              {versionBadge(row)}
            </span>
          </div>
        </div>
        <span className='shrink-0'>
          <StatusPill status={row.status} />
        </span>
      </div>

      <div className='flex flex-col gap-2 rounded-md bg-surface-container-lowest p-2.5'>
        <div className='flex items-center justify-between gap-2 font-label-sm text-[12px] text-foreground-muted-light'>
          <div className='flex min-w-0 items-center gap-1.5'>
            <MaterialIcon
              name='linear_scale'
              size={16}
              className={active ? 'text-secondary' : 'text-foreground-muted-light'}
            />
            <span className='truncate font-medium text-on-surface'>
              {!active && nodes.length === 0
                ? i18n.t('copy.def.topologyOnSelect')
                : topologyPending
                  ? i18n.t('copy.def.topologyLoading')
                  : `节点拓扑流转 (${stages || (nodes.length ? 1 : 0)}阶段 · ${nodes.length}节点)`}
            </span>
          </div>
          {sla ? (
            <span
              className={cn(
                'flex shrink-0 items-center gap-1 font-code-sm text-[11px]',
                sla.warn ? 'text-status-warning' : 'text-foreground-muted-light'
              )}
            >
              {sla.icon ? <MaterialIcon name={sla.icon} size={13} /> : null}
              {sla.text}
            </span>
          ) : null}
        </div>
        {nodes.length > 0 ? (
          <div className='flex items-center gap-1.5 overflow-x-auto py-0.5 font-code-sm text-[11px]'>
            {nodes.map((node, index) => {
              const chip = nodeChip(node)
              return (
                <span key={node.code} className='contents'>
                  {index > 0 ? (
                    <MaterialIcon
                      name='trending_flat'
                      size={14}
                      className='shrink-0 text-outline-variant'
                    />
                  ) : null}
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 rounded px-2 py-1',
                      chip.className
                    )}
                  >
                    {chip.icon ? (
                      <MaterialIcon name={chip.icon} size={12} />
                    ) : chip.dot ? (
                      <span className='h-1.5 w-1.5 rounded-full bg-secondary' />
                    ) : null}
                    <span className='max-w-[9rem] truncate'>
                      {node.name || node.code}
                    </span>
                  </span>
                </span>
              )
            })}
          </div>
        ) : topologyPending || !active ? null : (
          <p className='font-body-sm text-[12px] text-foreground-muted-light'>
            暂无节点拓扑，进入编排后会显示流转条。
          </p>
        )}
      </div>

      <div className='flex flex-col justify-between gap-2 pt-1 sm:flex-row sm:items-center'>
        <div className='flex flex-wrap items-center gap-4 font-body-sm text-[12px] text-foreground-muted-light'>
          {scope ? (
            <span className='flex items-center gap-1'>
              <MaterialIcon name={scope.icon} size={15} />
              <span>{scope.text}</span>
            </span>
          ) : null}
          <span className='flex items-center gap-1'>
            <MaterialIcon
              name={draft || activeCount === 0 ? 'pause_circle' : 'play_circle'}
              size={15}
              className={
                !draft && activeCount > 0
                  ? 'text-status-success'
                  : 'text-foreground-muted-light'
              }
            />
            <span
              className={cn(
                'font-code-sm font-medium',
                !draft && activeCount > 0
                  ? 'text-on-surface'
                  : 'text-foreground-muted-light'
              )}
            >
              {activeCount}
            </span>
            {draft ? ' 笔运行 (未发布)' : ' 笔活跃实例'}
          </span>
          <span className='font-code-sm'>
            {formatDateTime(row.updateTime, locale) || '—'}
          </span>
        </div>
        <div
          className='flex items-center gap-1 self-end sm:self-auto'
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {deprecated ? (
            <>
              <ActionLink icon='visibility' label={i18n.t('copy.def.viewHistory')} onClick={onView} />
              <ActionLink
                icon='content_copy'
                label={i18n.t('copy.def.duplicate')}
                onClick={onDesign}
              />
            </>
          ) : (
            <>
              <ActionLink
                icon='design_services'
                label={draft ? i18n.t('copy.def.continueCanvas') : i18n.t('copy.def.design')}
                tone='secondary'
                onClick={onDesign}
                loading={editing}
              />
              {draft ? (
                <ActionLink icon='publish' label={i18n.t('copy.def.publishNow')} onClick={onVersions} />
              ) : (
                <ActionLink icon='history' label={i18n.t('copy.def.versions')} onClick={onVersions} />
              )}
              <ActionLink icon='dynamic_form' label={i18n.t('copy.def.form')} onClick={onForm} />
            </>
          )}
          {published ? (
            <ActionLink
              icon='pause_circle'
              label={i18n.t('copy.def.offline')}
              tone='danger'
              onClick={onOffline}
            />
          ) : (
            <ActionLink
              icon='delete'
              label={i18n.t('copy.def.delete')}
              tone='danger'
              loading={deleting}
              onClick={onDelete}
            />
          )}
        </div>
      </div>
    </div>
  )
}

function DetailPanel({
  row,
  detail,
  activeCount,
  onEnterCanvas,
  onForm,
  onPublish,
  onView,
  onOffline,
}: {
  row?: FlowDefinitionSummary
  detail?: FlowDefinitionDetail
  activeCount: number
  onEnterCanvas: () => void
  onForm: () => void
  onPublish: () => void
  onView: () => void
  onOffline: () => void
}) {
  if (!row) {
    return (
      <SurfaceCard className='sticky top-20 flex flex-col overflow-hidden shadow-sm xl:col-span-4'>
        <EmptyPanel
          dense
          icon='account_tree'
          title={i18n.t('copy.def.selectModel')}
          description={i18n.t('copy.def.selectModelHint')}
        />
      </SurfaceCard>
    )
  }

  const nodes = detail?.dsl?.nodes ?? []
  const formTitle =
    detail?.formSchemaJson &&
    (() => {
      try {
        const parsed = JSON.parse(detail.formSchemaJson) as { title?: string }
        return parsed.title
      } catch {
        return null
      }
    })()

  return (
    <SurfaceCard className='sticky top-20 flex flex-col overflow-hidden shadow-sm xl:col-span-4'>
      <div className='flex items-center justify-between border-b border-surface-container bg-surface-container-low/70 p-4'>
        <div className='flex min-w-0 flex-col'>
          <div className='flex items-center gap-1.5 font-code-sm text-[11px] font-medium text-secondary'>
            <MaterialIcon name='tune' size={14} />
            <span>{i18n.t('copy.def.detailTitle')}</span>
          </div>
          <h2 className='truncate font-headline-sm font-semibold text-on-surface'>
            {row.title}
          </h2>
        </div>
        <span
          className={cn(
            'rounded px-2 py-0.5 font-code-sm text-[11px] font-medium',
            row.status === 'PUBLISHED'
              ? 'bg-status-success-bg-light text-status-success'
              : row.status === 'DRAFT'
                ? 'bg-status-info-bg-light text-secondary'
                : 'bg-surface-container text-foreground-muted-light'
          )}
        >
          {versionBadge(row)}
        </span>
      </div>

      <div className='flex max-h-[calc(100vh-160px)] flex-col gap-5 overflow-y-auto p-4'>
        <div className='flex flex-col gap-2.5 rounded-lg bg-surface-container-low/50 p-3'>
          <MetaRow label={i18n.t('copy.def.defKey')} value={row.defKey} mono />
          <MetaRow
            label={i18n.t('copy.def.activeInstances')}
            value={`${activeCount} 笔运行中`}
            valueClass='font-bold text-status-success'
          />
          <MetaRow
            label={i18n.t('copy.def.linkedForm')}
            value={formTitle || (detail?.formSchemaJson ? '已关联自定义表单' : '未编排表单')}
            valueClass='cursor-pointer text-secondary hover:underline'
            onValueClick={onForm}
          />
          <MetaRow
            label={i18n.t('copy.def.categoryUrgency')}
            value={`${row.category || '未分类'} · ${urgencyLabel(row.urgency)}`}
          />
        </div>

        <div className='flex flex-col gap-2.5'>
          <div className='flex items-center justify-between'>
            <span className='inline-flex items-center gap-1 font-label-sm font-semibold text-on-surface'>
              <MaterialIcon name='alt_route' size={16} className='text-secondary' />
              DAG 节点执行拓扑 ({nodes.length} 步链路)
            </span>
            <span className='font-code-sm text-[11px] text-foreground-muted-light'>
              DSL
            </span>
          </div>
          {nodes.length === 0 ? (
            <p className='font-body-sm text-[12px] text-foreground-muted-light'>
              暂无节点拓扑，请进入编排画布完善。
            </p>
          ) : (
            <div className='relative flex flex-col gap-3.5'>
              {nodes.map((node, index) => (
                <div key={node.code} className='relative flex flex-col gap-0.5 pl-6'>
                  {index < nodes.length - 1 ? (
                    <span className='absolute top-[9px] left-[5px] h-[calc(100%+0.875rem)] w-px -translate-x-1/2 bg-surface-container' />
                  ) : null}
                  <span
                    className={cn(
                      'absolute top-1 left-0 z-[1] size-2.5 rounded-full ring-2 ring-surface-container-lowest',
                      nodeDotClass(node.type)
                    )}
                  />
                  <div className='flex items-center justify-between text-[12px]'>
                    <span className='font-body-md-medium font-medium text-on-surface'>
                      [{String(index + 1).padStart(2, '0')} {nodeTypeLabel(node.type)}]{' '}
                      {node.name}
                    </span>
                    <span className='rounded bg-surface-container px-1 font-code-sm text-[10px] text-foreground-muted-light'>
                      {node.type}
                    </span>
                  </div>
                  <p className='font-body-sm text-[11px] text-foreground-muted-light'>
                    {node.code}
                    {node.slaHours != null ? ` · SLA ${node.slaHours}h` : ''}
                    {node.approveMode ? ` · ${node.approveMode}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {row.status === 'PUBLISHED' ? (
          <div className='flex flex-col gap-2.5 rounded-lg bg-status-warning-bg-light/70 p-3.5'>
            <div className='flex items-center gap-1.5 text-status-warning'>
              <MaterialIcon name='gavel' size={18} />
              <span className='font-body-md-medium font-semibold text-on-surface'>
                生产环境受控操作
              </span>
            </div>
            <p className='font-body-sm text-[12px] leading-relaxed text-on-surface-variant'>
              模型下线后将
              <strong className='text-status-destructive'>阻断一切新发起申请</strong>
              。正在执行中的{' '}
              <strong className='font-code-sm text-on-surface'>{activeCount} 笔</strong>{' '}
              存量实例不受影响，将平滑沿用当前版本完整流转直至闭环。
            </p>
            <Button
              variant='destructive'
              className='h-8 w-full text-[12px]'
              onClick={onOffline}
            >
              <MaterialIcon name='pause_circle' size={15} />
              {i18n.t('copy.def.offlineVersion')}
            </Button>
          </div>
        ) : null}

        <div className='flex flex-col gap-2 border-t border-surface-container pt-1'>
          <Button
            className='h-9 w-full bg-secondary text-on-secondary hover:bg-secondary-container'
            onClick={onEnterCanvas}
          >
            <MaterialIcon name='account_tree' size={18} />
            进入编排画布进行完整设计
          </Button>
          <div className='grid grid-cols-2 gap-2'>
            <Button
              variant='secondary'
              className='h-8 text-[12px]'
              onClick={row.status === 'DRAFT' ? onPublish : onView}
            >
              <MaterialIcon
                name={row.status === 'DRAFT' ? 'publish' : 'science'}
                size={15}
              />
              {row.status === 'DRAFT' ? '发布版本' : '只读预览'}
            </Button>
            <Button variant='secondary' className='h-8 text-[12px]' onClick={onForm}>
              <MaterialIcon name='dynamic_form' size={15} />
              表单编排
            </Button>
          </div>
        </div>
      </div>
    </SurfaceCard>
  )
}

/**
 * 平滑下线已发布版本。平滑过渡只阻断新发起；强制迁移要求同键另有已发布版本且节点兼容。
 */
function OfflineDefinitionDialog({
  row,
  formTitle,
  pending,
  onClose,
  onConfirm,
}: {
  row?: FlowDefinitionSummary
  formTitle?: string
  pending: boolean
  onClose: () => void
  onConfirm: (strategy: DeprecateStrategy) => void
}) {
  const { t, i18n: localeI18n } = useTranslation()
  const { superAdmin } = useAuthority()
  const [strategy, setStrategy] = useState<DeprecateStrategy>('SMOOTH')
  const [ack, setAck] = useState(false)
  const profile = useQuery({
    queryKey: ['profile'],
    queryFn: () => profileApi.get(),
    enabled: Boolean(row),
    staleTime: 60_000,
  })
  const preview = useQuery({
    queryKey: ['process-definition-deprecation', row?.id],
    queryFn: () => definitionsApi.deprecationPreview(row!.id),
    enabled: Boolean(row?.id),
  })

  useEffect(() => {
    setStrategy('SMOOTH')
    setAck(false)
  }, [row?.id])

  const locale = localeI18n.language === 'en' ? 'en' : 'zh-CN'
  const running = preview.data ? Number(preview.data.runningInstanceCount ?? 0) : null
  const runningLabel =
    running == null || Number.isNaN(running) ? '…' : running.toLocaleString(locale)
  const versionLabel = row ? versionBadge(row) : ''
  const operator = superAdmin
    ? 'SUPER_ADMIN'
    : profile.data?.nickname ||
      profile.data?.username ||
      profile.data?.userCode ||
      '—'
  const linkedForm = formTitle || t('copy.def.noForm')

  return (
    <Dialog
      open={Boolean(row)}
      onClose={() => {
        if (!pending) onClose()
      }}
      title={t('copy.def.offlineTitle')}
      description={t('copy.def.offlineSubtitle')}
      className='max-w-lg border-border-light bg-white shadow-2xl'
      headerClassName='border-border-light'
      bodyClassName='flex flex-col gap-4'
      footerClassName='flex-col items-stretch justify-between gap-3 border-border-light bg-slate-50/70 sm:flex-row sm:items-center'
      leading={
        <span className='flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600'>
          <MaterialIcon name='warning' size={22} />
        </span>
      }
      footer={
        row ? (
          <>
            <div className='flex items-center gap-1.5 text-[11px] text-foreground-muted-light'>
              <MaterialIcon name='verified_user' size={15} className='text-slate-400' />
              <span>
                {t('copy.def.deleteOperator')}{' '}
                <strong className='font-code-sm text-on-surface'>{operator}</strong>
                {' · '}
                {t('copy.def.deleteAudit')}
              </span>
            </div>
            <div className='flex items-center justify-end gap-2'>
              <Button variant='outline' className='h-9' disabled={pending} onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button
                className='h-9 bg-amber-600 text-white hover:bg-amber-700'
                disabled={!ack || preview.isPending}
                isLoading={pending}
                onClick={() => onConfirm(strategy)}
              >
                <MaterialIcon name='pause_circle' size={16} />
                {t('copy.def.offlineConfirm')}
              </Button>
            </div>
          </>
        ) : null
      }
    >
      {row ? (
        <>
          <div className='flex flex-col gap-2.5 rounded-lg border border-border-light bg-slate-50 p-3.5'>
            <div className='flex items-center justify-between gap-2'>
              <span className='font-body-md-medium text-[13px] font-semibold text-on-surface'>
                {row.title}
              </span>
              <div className='flex shrink-0 items-center gap-1.5'>
                <span className='rounded bg-status-success-bg-light px-1.5 py-0.5 font-code-sm text-[11px] font-medium text-status-success'>
                  {versionLabel}
                </span>
                <StatusPill status={row.status} />
              </div>
            </div>
            <div className='flex items-center justify-between border-t border-border-light/60 pt-1 text-[12px]'>
              <span className='text-foreground-muted-light'>{t('copy.def.offlineKey')}</span>
              <span className='rounded border border-border-light bg-white px-2 py-0.5 font-code-sm text-[11px] font-medium text-on-surface'>
                {row.defKey}
              </span>
            </div>
            <div className='flex items-center justify-between text-[12px]'>
              <span className='text-foreground-muted-light'>{t('copy.def.offlineRunning')}</span>
              <span className='font-body-sm text-on-surface'>
                <strong className='font-code-sm text-status-success'>{runningLabel}</strong>{' '}
                {t('copy.def.offlineRunningUnit')}
              </span>
            </div>
          </div>

          <div className='flex flex-col gap-2'>
            <span className='font-label-sm font-semibold text-on-surface'>
              {t('copy.def.offlineStrategy')}
            </span>
            <RadioGroup
              value={strategy}
              onValueChange={(value) => setStrategy(value as DeprecateStrategy)}
              className='gap-2'
            >
              <label
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5',
                  strategy === 'SMOOTH'
                    ? 'border-amber-300 bg-amber-50/60'
                    : 'border-border-light'
                )}
              >
                <RadioGroupItem value='SMOOTH' className='mt-0.5' disabled={pending} />
                <span className='min-w-0'>
                  <span className='flex items-center gap-2 font-body-md-medium text-on-surface'>
                    {t('copy.def.offlineSmooth')}
                    <span className='rounded bg-amber-100 px-1.5 py-0.5 font-label-sm text-[11px] text-amber-700'>
                      {t('copy.def.offlineRecommended')}
                    </span>
                  </span>
                  <span className='mt-1 block font-body-sm text-[12px] leading-relaxed text-foreground-muted-light'>
                    {t('copy.def.offlineSmoothHint', {
                      count: runningLabel,
                      version: versionLabel,
                    })}
                  </span>
                </span>
              </label>
              <label
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5',
                  strategy === 'MIGRATE'
                    ? 'border-amber-300 bg-amber-50/60'
                    : 'border-border-light'
                )}
              >
                <RadioGroupItem value='MIGRATE' className='mt-0.5' disabled={pending} />
                <span className='min-w-0'>
                  <span className='font-body-md-medium text-on-surface'>
                    {t('copy.def.offlineMigrate')}
                  </span>
                  <span className='mt-1 block font-body-sm text-[12px] leading-relaxed text-foreground-muted-light'>
                    {t('copy.def.offlineMigrateHint')}
                  </span>
                </span>
              </label>
            </RadioGroup>
          </div>

          <div className='flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/80 p-3.5'>
            <MaterialIcon name='info' size={18} className='mt-0.5 shrink-0 text-amber-600' />
            <p className='text-[12px] leading-relaxed text-amber-950'>
              {t('copy.def.offlineFormPrefix')}{' '}
              <strong className='font-code-sm'>{linkedForm}</strong>{' '}
              {t('copy.def.offlineFormSuffix')}
            </p>
          </div>

          <label className='flex cursor-pointer items-center gap-2 select-none'>
            <Checkbox
              checked={ack}
              disabled={pending}
              onCheckedChange={(value) => setAck(value === true)}
              className='border-border-light data-[state=checked]:border-amber-600 data-[state=checked]:bg-amber-600'
            />
            <span className='font-body-sm text-[12px] text-on-surface-variant'>
              {t('copy.def.offlineAck', { count: runningLabel })}
            </span>
          </label>
        </>
      ) : null}
    </Dialog>
  )
}

/**
 * 删除流程定义确认：核对定义键、勾选不可逆说明后才提交删除。
 * 运行中版本不进入此弹窗。
 */
function DeleteDefinitionDialog({
  row,
  activeCount,
  pending,
  onClose,
  onConfirm,
}: {
  row?: FlowDefinitionSummary
  activeCount: number
  pending: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const { t, i18n: localeI18n } = useTranslation()
  const { superAdmin } = useAuthority()
  const [confirmKey, setConfirmKey] = useState('')
  const [ack, setAck] = useState(false)
  const profile = useQuery({
    queryKey: ['profile'],
    queryFn: () => profileApi.get(),
    enabled: Boolean(row),
    staleTime: 60_000,
  })
  const history = useQuery({
    queryKey: ['process-instances-by-def-key', row?.defKey],
    queryFn: () =>
      instancesApi.page({ current: 1, size: 1, keyword: row!.defKey }),
    enabled: Boolean(row?.defKey),
  })

  useEffect(() => {
    setConfirmKey('')
    setAck(false)
  }, [row?.id])

  const locale = localeI18n.language === 'en' ? 'en' : 'zh-CN'
  const historyTotal = history.data ? Number(history.data.total ?? 0) : null
  const historyLabel =
    historyTotal == null || Number.isNaN(historyTotal)
      ? '…'
      : historyTotal.toLocaleString(locale)
  const operator = superAdmin
    ? 'SUPER_ADMIN'
    : profile.data?.nickname ||
      profile.data?.username ||
      profile.data?.userCode ||
      '—'
  const keyMatched = confirmKey.trim() === row?.defKey

  return (
    <Dialog
      open={Boolean(row)}
      onClose={() => {
        if (!pending) onClose()
      }}
      title={t('copy.def.deleteTitle')}
      description={t('copy.def.deleteSubtitle')}
      className='max-w-[540px] border-border-light bg-white shadow-2xl'
      headerClassName='border-border-light'
      bodyClassName='flex flex-col gap-4'
      footerClassName='flex-col items-stretch justify-between gap-3 border-border-light bg-slate-50/70 sm:flex-row sm:items-center'
      leading={
        <span className='flex size-10 shrink-0 items-center justify-center rounded-full border border-red-100 bg-red-50 text-red-600'>
          <MaterialIcon name='delete_forever' size={22} />
        </span>
      }
      footer={
        row ? (
          <>
            <div className='flex items-center gap-1.5 text-[11px] text-foreground-muted-light'>
              <MaterialIcon name='verified_user' size={15} className='text-slate-400' />
              <span>
                {t('copy.def.deleteOperator')}{' '}
                <strong className='font-code-sm text-on-surface'>{operator}</strong>
                {' · '}
                {t('copy.def.deleteAudit')}
              </span>
            </div>
            <div className='flex items-center justify-end gap-2'>
              <Button variant='outline' className='h-9' disabled={pending} onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button
                variant='destructive'
                className='h-9 bg-red-600 hover:bg-red-700'
                disabled={!keyMatched || !ack}
                isLoading={pending}
                onClick={onConfirm}
              >
                <MaterialIcon name='delete' size={16} />
                {t('copy.def.deleteConfirm')}
              </Button>
            </div>
          </>
        ) : null
      }
    >
      {row ? (
        <>
          <div className='flex flex-col gap-2.5 rounded-lg border border-border-light bg-slate-50 p-3.5'>
            <div className='flex items-center justify-between gap-2'>
              <span className='font-body-md-medium text-[13px] font-semibold text-on-surface'>
                {row.title}
              </span>
              <div className='flex shrink-0 items-center gap-1.5'>
                <span className='rounded bg-surface-container px-1.5 py-0.5 font-code-sm text-[11px] font-medium text-foreground-muted-light'>
                  {versionBadge(row)}
                </span>
                <StatusPill status={row.status} />
              </div>
            </div>
            <div className='flex items-center justify-between border-t border-border-light/60 pt-1 text-[12px]'>
              <span className='text-foreground-muted-light'>{t('copy.def.deleteKey')}</span>
              <span className='rounded border border-border-light bg-white px-2 py-0.5 font-code-sm text-[11px] font-medium text-on-surface'>
                {row.defKey}
              </span>
            </div>
            <div className='flex items-center justify-between text-[12px]'>
              <span className='text-foreground-muted-light'>{t('copy.def.deleteHistory')}</span>
              <span className='font-body-sm text-[12px] text-on-surface'>
                <strong className='font-code-sm'>{historyLabel}</strong>{' '}
                {t('copy.def.deleteHistoryKeep')}
              </span>
            </div>
          </div>

          <div className='flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/80 p-3.5'>
            <MaterialIcon name='warning' size={18} className='mt-0.5 shrink-0 text-amber-600' />
            <div className='flex flex-col gap-1 text-[12px] leading-relaxed text-amber-950'>
              <div>
                <strong className='font-semibold'>{t('copy.def.deleteInFlightTitle')}</strong>
                {t('copy.def.deleteInFlightBody', {
                  count: activeCount.toLocaleString(locale),
                })}
                <strong
                  className={cn(
                    'font-code-sm',
                    activeCount === 0 ? 'text-emerald-700' : 'text-red-700'
                  )}
                >
                  {activeCount.toLocaleString(locale)}
                  {t('copy.def.deleteCountUnit')
                    ? ` ${t('copy.def.deleteCountUnit')}`
                    : ''}
                </strong>
                {activeCount === 0
                  ? t('copy.def.deleteInFlightClear')
                  : t('copy.def.deleteInFlightBlocked')}
              </div>
              <div>
                <strong className='font-semibold text-red-700'>
                  {t('copy.def.deleteCascadeTitle')}
                </strong>
                {t('copy.def.deleteCascadeBody')}
              </div>
            </div>
          </div>

          <div className='flex flex-col gap-3 pt-1'>
            <label className='flex flex-col gap-1.5'>
              <span className='font-body-sm text-[13px] font-medium text-on-surface'>
                {t('copy.def.deleteTypePrefix')}{' '}
                <code className='rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-code-sm text-[12px] text-red-600'>
                  {row.defKey}
                </code>{' '}
                {t('copy.def.deleteTypeSuffix')}
              </span>
              <Input
                value={confirmKey}
                placeholder={row.defKey}
                autoComplete='off'
                disabled={pending}
                onChange={(event) => setConfirmKey(event.target.value)}
                className='h-9 border-border-light font-code-sm text-[13px] shadow-none focus-visible:border-red-500 focus-visible:ring-red-500/20'
              />
            </label>
            <label className='flex cursor-pointer items-center gap-2 select-none'>
              <Checkbox
                checked={ack}
                disabled={pending}
                onCheckedChange={(value) => setAck(value === true)}
                className='border-border-light data-[state=checked]:border-red-600 data-[state=checked]:bg-red-600'
              />
              <span className='font-body-sm text-[12px] text-on-surface-variant'>
                {t('copy.def.deleteAck')}
              </span>
            </label>
          </div>
        </>
      ) : null}
    </Dialog>
  )
}

function MetaRow({
  label,
  value,
  mono,
  valueClass,
  onValueClick,
}: {
  label: string
  value: string
  mono?: boolean
  valueClass?: string
  onValueClick?: () => void
}) {
  return (
    <div className='flex items-center justify-between text-[12px]'>
      <span className='text-foreground-muted-light'>{label}</span>
      <button
        type='button'
        disabled={!onValueClick}
        onClick={onValueClick}
        className={cn(
          mono ? 'font-code-sm font-medium text-on-surface' : 'font-code-sm text-on-surface',
          valueClass,
          !onValueClick && 'cursor-default'
        )}
      >
        {value}
      </button>
    </div>
  )
}

function StatusPill({ status }: { status: string }) {
  if (status === 'PUBLISHED') {
    return (
      <span className='inline-flex items-center gap-1.5 rounded-full bg-status-success-bg-light px-2.5 py-1 font-label-sm text-[12px] font-medium text-status-success'>
        <span className='h-1.5 w-1.5 animate-pulse rounded-full bg-status-success' />
        运行中
      </span>
    )
  }
  if (status === 'DRAFT') {
    return (
      <span className='inline-flex items-center gap-1.5 rounded-full bg-status-info-bg-light px-2.5 py-1 font-label-sm text-[12px] font-medium text-secondary'>
        <span className='h-1.5 w-1.5 rounded-full bg-secondary' />
        草稿编辑中
      </span>
    )
  }
  return (
    <span className='inline-flex items-center gap-1.5 rounded-full bg-surface-container px-2.5 py-1 font-label-sm text-[12px] font-medium text-foreground-muted-light'>
      <span className='h-1.5 w-1.5 rounded-full bg-outline' />
      已下线
    </span>
  )
}

function ActionLink({
  icon,
  label,
  onClick,
  tone,
  loading,
}: {
  icon: string
  label: string
  onClick: () => void
  tone?: 'secondary' | 'danger'
  loading?: boolean
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      disabled={loading}
      className={cn(
        'flex items-center gap-1 rounded px-2.5 py-1 font-label-sm transition-colors hover:bg-surface-container',
        tone === 'secondary' && 'text-secondary',
        tone === 'danger' && 'text-status-destructive',
        !tone && 'text-on-surface'
      )}
    >
      <MaterialIcon name={icon} size={15} />
      <span>{loading ? i18n.t('copy.def.processing') : label}</span>
    </button>
  )
}

function startScopeHint(
  meta: WorkflowDslMeta | undefined,
  category?: string
): { icon: string; text: string } | null {
  if (!meta) {
    return category ? { icon: 'category', text: category } : null
  }
  const type = (meta.startScopeType ?? 'ALL').trim().toUpperCase() || 'ALL'
  const count = (meta.startScopeRefs ?? '')
    .split(/[,，\s]+/)
    .map((item) => item.trim())
    .filter(Boolean).length
  if (type === 'DEPT') {
    return {
      icon: 'apartment',
      text: count
        ? i18n.t('copy.scope.deptCount', { count })
        : i18n.t('copy.scope.dept'),
    }
  }
  if (type === 'POSITION') {
    return {
      icon: 'badge',
      text: count
        ? i18n.t('copy.scope.positionCount', { count })
        : i18n.t('copy.scope.position'),
    }
  }
  if (type === 'USER') {
    return {
      icon: 'person',
      text: count
        ? i18n.t('copy.scope.userCount', { count })
        : i18n.t('copy.assignee.user'),
    }
  }
  return { icon: 'public', text: i18n.t('copy.scope.all') }
}

function slaCaption(
  nodes: WorkflowDslNode[],
  draft: boolean,
  deprecated: boolean
): { text: string; warn: boolean; icon?: string } | null {
  if (draft) {
    return { text: i18n.t('copy.def.draftCopy'), warn: true, icon: 'edit_note' }
  }
  if (deprecated) return { text: i18n.t('copy.status.offline'), warn: false }
  const hours = nodes.reduce((max, node) => Math.max(max, node.slaHours ?? 0), 0)
  if (hours > 0) return { text: `SLA: ${hours}h 内审批闭环`, warn: false }
  return null
}

function nodeChip(node: WorkflowDslNode): {
  icon?: string
  dot?: boolean
  className: string
} {
  if (
    node.type === 'GATEWAY' ||
    node.type === 'INCLUSIVE' ||
    node.type === 'PARALLEL'
  ) {
    return {
      icon: 'alt_route',
      className: 'bg-secondary-fixed/50 font-medium text-secondary',
    }
  }
  if (node.type === 'SERVICE') {
    return {
      icon: 'smart_toy',
      className: 'bg-status-info-bg-light text-status-info',
    }
  }
  if (node.type === 'END') {
    return { className: 'bg-surface-container-low text-foreground-muted-light' }
  }
  if (node.type === 'APPROVE') {
    return {
      icon: 'person',
      className: 'bg-surface-container-low text-on-surface',
    }
  }
  return {
    dot: true,
    className: 'bg-surface-container-low text-on-surface',
  }
}

function pickDraftId(
  versions: FlowDefinitionSummary[] | undefined,
  pick: string | undefined,
  target: FlowDefinitionSummary | undefined
) {
  const usable = (id?: string) =>
    Boolean(
      id && versions?.some((item) => item.id === id && item.status === 'DRAFT')
    )
  if (usable(pick)) return pick
  if (usable(target?.id)) return target?.id
  return versions?.find((item) => item.status === 'DRAFT')?.id
}

function formTitleOf(formSchemaJson?: string | null) {
  if (!formSchemaJson) return undefined
  try {
    const parsed = JSON.parse(formSchemaJson) as { title?: string }
    return parsed.title?.trim() || undefined
  } catch {
    return undefined
  }
}

function versionBadge(row: Pick<FlowDefinitionSummary, 'version' | 'status'>) {
  if (row.status === 'DRAFT') {
    return row.version && row.version > 0 ? `v${row.version}-DRAFT` : 'DRAFT'
  }
  if (row.status === 'DEPRECATED') return `v${row.version}-DEPRECATED`
  return `v${row.version}-RELEASE`
}

function statusLabel(status: string) {
  if (status === 'DRAFT') return i18n.t('copy.status.draftShort')
  if (status === 'PUBLISHED') return i18n.t('copy.status.running')
  if (status === 'DEPRECATED') return i18n.t('copy.status.offline')
  return status
}

function urgencyLabel(urgency?: string | null) {
  if (urgency === 'IMPORTANT' || urgency === '重要关注') return i18n.t('copy.urgency.important')
  if (urgency === 'URGENT' || urgency === '紧急阻断') return i18n.t('copy.urgency.urgent')
  return i18n.t('copy.urgency.normal')
}

function nodeTypeLabel(type: string) {
  switch (type) {
    case 'START':
      return i18n.t('copy.node.start')
    case 'END':
      return i18n.t('copy.node.end')
    case 'APPROVE':
      return i18n.t('copy.node.approve')
    case 'GATEWAY':
    case 'INCLUSIVE':
    case 'PARALLEL':
      return i18n.t('copy.node.gateway')
    case 'SERVICE':
      return i18n.t('copy.node.auto')
    case 'JOIN':
      return i18n.t('copy.node.join')
    default:
      return type
  }
}

function nodeDotClass(type: string) {
  if (type === 'START' || type === 'APPROVE') return 'bg-secondary'
  if (type === 'GATEWAY' || type === 'INCLUSIVE' || type === 'PARALLEL') {
    return 'bg-status-warning'
  }
  if (type === 'SERVICE') return 'bg-status-info'
  return 'bg-outline-variant'
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value)
}
