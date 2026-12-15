import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import i18n from '@/i18n'
import { useTranslation } from 'react-i18next'
import { useAuthority } from '@/api/authority'
import {
  archivesApi,
  type ArchiveSnapshot,
  type FlowArchiveDetail,
  type FlowArchiveSummary,
} from '@/api/process'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import { SurfaceCard } from '@/components/business/surface-card'
import { FormValuesPanel } from '@/features/process/form-values'

export function ProcessArchivedPage() {
  const { t } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [selectedId, setSelectedId] = useState<string>()
  const allowed = canOpen('/process/archived')

  const listQuery = useQuery({
    queryKey: ['process-archives', query],
    queryFn: () =>
      archivesApi.page({
        status: 'COMPLETED,REJECTED',
        keyword: query || undefined,
        current: 1,
        size: 50,
      }),
    enabled: allowed,
  })
  const records = useMemo(
    () => listQuery.data?.records ?? [],
    [listQuery.data?.records]
  )
  const selected = records.find((item) => item.id === selectedId) ?? records[0]

  const detailQuery = useQuery({
    queryKey: ['process-archive', selected?.id],
    queryFn: () => archivesApi.get(selected!.id),
    enabled: allowed && Boolean(selected?.id),
  })

  const completedCount = useMemo(
    () => records.filter((item) => item.status === 'COMPLETED').length,
    [records]
  )
  const rejectedCount = useMemo(
    () => records.filter((item) => item.status === 'REJECTED').length,
    [records]
  )

  if (authPending) return <PageStatus loading />
  if (!allowed) return <Forbidden />

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('process.archivedTitle')}
        badge={
          <>
            <Badge>{t('process.archivedBadge')}</Badge>
            <Badge tone='brand'>Snapshot v1/v2</Badge>
          </>
        }
        description={t('process.archivedDesc')}
        actions={
          <RefreshButton
            spinning={listQuery.isFetching}
            label={t('common.refresh')}
            onClick={() => {
              void listQuery.refetch()
              void detailQuery.refetch()
            }}
          />
        }
        status={
          <span className='inline-flex items-center gap-2 rounded-lg bg-surface-container-low px-3 py-1.5 font-label-sm text-foreground-muted-light'>
            <span className='h-2 w-2 rounded-full bg-status-success' />
            冻结归档
            <span className='font-code-sm font-semibold text-on-surface'>
              READ-ONLY
            </span>
          </span>
        }
      />

      <div className='grid gap-4 sm:grid-cols-3'>
        <ArchiveStat
          title={t('copy.arc.done')}
          glyph='task_alt'
          glyphClass='text-status-success'
          value={completedCount}
          meta='snapshot status=COMPLETED'
          bar='w-4/5'
        />
        <ArchiveStat
          title={t('copy.arc.rejected')}
          glyph='cancel'
          glyphClass='text-status-destructive'
          value={rejectedCount}
          meta='snapshot status=REJECTED'
          bar='w-2/5'
        />
        <ArchiveStat
          title={t('copy.arc.visible')}
          glyph='inventory_2'
          glyphClass='text-status-warning'
          value={records.length}
          meta='flow_archive 只读列表'
          bar='w-3/5'
        />
      </div>

      <SurfaceCard className='p-4'>
        <div className='flex flex-wrap items-end gap-3'>
          <div className='w-full max-w-md min-w-55 flex-1'>
            <div className='mb-1 font-label-sm text-foreground-muted-light'>
              关键词
            </div>
            <div className='relative'>
              <MaterialIcon
                name='search'
                size={16}
                className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
              />
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    setQuery(draft)
                    setSelectedId(undefined)
                  }
                }}
                placeholder='按流水号、定义键或标题筛选'
                className='h-10 w-full rounded-lg border border-input bg-transparent pr-3 pl-8 font-body-sm focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none'
              />
            </div>
          </div>
          <Button
            onClick={() => {
              setQuery(draft)
              setSelectedId(undefined)
            }}
          >
            <MaterialIcon name='filter_alt' size={16} />
            查询
          </Button>
          <Button
            variant='outline'
            onClick={() => {
              setDraft('')
              setQuery('')
            }}
          >
            {t('common.reset')}
          </Button>
        </div>
      </SurfaceCard>

      <div className='grid grid-cols-1 items-start gap-6 lg:grid-cols-12'>
        <div className='flex flex-col gap-3 lg:col-span-4'>
          <div className='flex items-center justify-between px-1'>
            <span className='font-label-sm font-semibold tracking-wider text-foreground-muted-light uppercase'>
              归档队列（{records.length} 条）
            </span>
            <span className='font-code-sm text-foreground-muted-light'>
              只读快照
            </span>
          </div>
          {listQuery.isLoading ? (
            <SurfaceCard>
              <EmptyPanel
                dense
                icon='hourglass_empty'
                title={t('copy.arc.loading')}
              />
            </SurfaceCard>
          ) : records.length === 0 ? (
            <SurfaceCard>
              <EmptyPanel
                dense
                icon='inventory_2'
                title={t('process.archivedEmpty')}
                description='终态实例会自动写入冻结快照。办结一条审批后再来看。'
              />
            </SurfaceCard>
          ) : (
            records.map((item) => (
              <ArchiveCard
                key={item.id}
                item={item}
                active={selected?.id === item.id}
                onSelect={() => setSelectedId(item.id)}
              />
            ))
          )}
        </div>

        <div className='lg:col-span-8'>
          {selected ? (
            <ArchiveDetail
              summary={selected}
              detail={detailQuery.data}
              loading={detailQuery.isLoading}
            />
          ) : (
            <SurfaceCard className='p-space-md'>
              <EmptyPanel
                icon='inventory_2'
                title={t('process.archivedEmpty')}
                description='从左侧选择一条冻结归档查看快照。'
              />
            </SurfaceCard>
          )}
        </div>
      </div>
    </div>
  )
}

function ArchiveDetail({
  summary,
  detail,
  loading,
}: {
  summary: FlowArchiveSummary
  detail?: FlowArchiveDetail
  loading: boolean
}) {
  const snap = (detail?.snapshot ?? {}) as ArchiveSnapshot
  const timeline = snap.timeline ?? []
  const variables = snap.variables ?? []
  const schemaLabel = `Snapshot v${detail?.schemaVersion ?? summary.schemaVersion ?? 1}`
  return (
    <SurfaceCard className='space-y-4 border border-border-light/70 p-6 shadow-xs'>
      <div className='flex flex-wrap items-start justify-between gap-3 border-b border-border-light/60 pb-4'>
        <div>
          <div className='flex flex-wrap items-center gap-2'>
            <Badge tone='brand'>{schemaLabel}</Badge>
            <span className='rounded bg-secondary-fixed px-2 py-0.5 font-code-sm font-semibold text-on-secondary-fixed'>
              {snap?.definition?.title || summary.defTitle || summary.defKey}
            </span>
            <Badge
              tone={summary.status === 'COMPLETED' ? 'success' : 'destructive'}
            >
              {summary.status}
            </Badge>
            <Badge>schema v{summary.schemaVersion}</Badge>
          </div>
          <h2 className='mt-1 font-headline-sm text-on-surface'>
            {snap?.instance?.bizNo || summary.bizNo}
          </h2>
          <p className='mt-1 font-code-sm text-foreground-muted-light'>
            {summary.defKey} · v{summary.defVersion} · archived{' '}
            {summary.archivedAt ?? '—'}
          </p>
        </div>
        <MaterialIcon
          name='inventory_2'
          size={22}
          className='text-foreground-muted-light'
        />
      </div>
      <div className='grid grid-cols-2 gap-3 rounded-lg border border-border-light/60 bg-surface-container-low p-3.5 md:grid-cols-4'>
        <Field label='发起时间' value={snap?.instance?.startedAt ?? '—'} />
        <Field label='结束时间' value={snap?.instance?.endedAt ?? '—'} />
        <Field
          label='发起人'
          value={
            snap?.instance?.starterNickname ||
            summary.starterNickname ||
            summary.starterUserId ||
            '—'
          }
        />
        <Field
          label='归档时间'
          value={detail?.archivedAt || summary.archivedAt || '—'}
        />
      </div>
      <div className='rounded-lg border border-border-light/60 bg-surface-subtle-light p-3'>
        <FormValuesPanel
          title={i18n.t('copy.arc.snapshot')}
          formJson={snap?.instance?.formJson}
          formFields={detail?.formFields}
          loading={loading}
        />
      </div>
      {variables.length > 0 ? (
        <div className='rounded-lg border border-border-light/60 bg-surface-subtle-light p-3'>
          <span className='mb-2 block font-label-sm text-foreground-muted-light'>
            流程变量（Schema v2）
          </span>
          <ul className='space-y-1.5'>
            {variables.map((item, index) => (
              <li
                key={`${item.scope}-${item.nodeCode}-${item.key}-${index}`}
                className='font-code-sm text-[12px]'
              >
                <span className='text-foreground-muted-light'>
                  [{item.scope}
                  {item.nodeCode ? `:${item.nodeCode}` : ''}]
                </span>{' '}
                <span className='font-semibold text-on-surface'>
                  {item.key}
                </span>
                {' = '}
                <span className='break-all whitespace-pre-wrap'>
                  {item.value ?? 'null'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <ol className='flex flex-col'>
        {loading ? (
          <li className='font-body-sm text-foreground-muted-light'>
            加载时间轴…
          </li>
        ) : timeline.length === 0 ? (
          <li className='font-body-sm text-foreground-muted-light'>
            快照无时间轴
          </li>
        ) : (
          timeline.map((step, index) => (
            <li
              key={step.taskId || `${step.nodeCode}-${index}`}
              className='flex gap-3'
            >
              <div className='relative flex w-5 shrink-0 flex-col items-center'>
                {index < timeline.length - 1 ? (
                  <span
                    className='absolute top-5 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-border-light'
                    aria-hidden
                  />
                ) : null}
                <span
                  className={cn(
                    'relative z-10 flex size-5 items-center justify-center rounded-full',
                    step.status === 'APPROVED'
                      ? 'bg-status-success text-white'
                      : step.status === 'REJECTED'
                        ? 'bg-status-destructive text-white'
                        : 'bg-surface-container-high text-foreground-muted-light'
                  )}
                >
                  <MaterialIcon name='check' size={14} />
                </span>
              </div>
              <div
                className={cn(
                  'min-w-0 flex-1',
                  index < timeline.length - 1 && 'pb-4'
                )}
              >
                <div className='font-body-md-medium text-on-surface'>
                  {step.nodeName} · {step.status}
                </div>
                <p className='font-label-sm text-foreground-muted-light'>
                  {step.assigneeNickname || step.assigneeUserId || '—'}
                  {step.completedAt ? ` · ${step.completedAt}` : ''}
                  {step.comment ? ` · ${step.comment}` : ''}
                </p>
              </div>
            </li>
          ))
        )}
      </ol>
      <p className='flex items-center gap-1 font-body-sm text-foreground-muted-light'>
        <MaterialIcon name='lock' size={16} />
        冻结快照只读，引擎升级不改写本条 JSON。
      </p>
    </SurfaceCard>
  )
}

function ArchiveCard({
  item,
  active,
  onSelect,
}: {
  item: FlowArchiveSummary
  active: boolean
  onSelect: () => void
}) {
  return (
    <button
      type='button'
      onClick={onSelect}
      className={cn(
        'rounded-xl bg-surface-container-lowest p-4 text-left shadow-xs transition-all',
        active
          ? 'border-2 border-secondary shadow-sm ring-4 ring-secondary/10'
          : 'border border-border-light/80 hover:border-outline-variant hover:shadow-sm'
      )}
    >
      <div className='mb-2 flex items-center justify-between gap-2'>
        <span className='font-code-sm text-xs font-semibold text-foreground-muted-light'>
          #{item.bizNo}
        </span>
        <Badge tone={item.status === 'COMPLETED' ? 'success' : 'destructive'}>
          {item.status}
        </Badge>
      </div>
      <h2 className='mb-2 font-body-md-medium leading-snug text-on-surface'>
        {item.defTitle || item.defKey}
      </h2>
      <div className='flex items-center justify-between gap-2 border-t border-border-light/60 pt-2 font-body-sm text-on-surface-variant'>
        <span className='truncate'>
          {item.starterNickname || item.starterUserId || '—'}
        </span>
        <span className='shrink-0 font-code-sm text-[11px]'>
          {item.archivedAt || ''}
        </span>
      </div>
    </button>
  )
}

function ArchiveStat({
  title,
  glyph,
  glyphClass,
  value,
  meta,
  bar,
}: {
  title: string
  glyph: string
  glyphClass: string
  value: number
  meta: string
  bar: string
}) {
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
      <p className='mt-1 font-label-sm text-foreground-muted-light'>{meta}</p>
      <div className='mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-container-low'>
        <div className={cn('h-full rounded-full bg-secondary', bar)} />
      </div>
    </SurfaceCard>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className='flex flex-col gap-0.5'>
      <span className='font-label-sm text-foreground-muted-light'>{label}</span>
      <span className='font-body-sm text-on-surface'>{value}</span>
    </div>
  )
}
