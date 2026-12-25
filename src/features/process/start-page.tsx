import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useAuthority } from '@/api/authority'
import {
  definitionsApi,
  instancesApi,
  startDraftsApi,
  type FlowDefinitionSummary,
} from '@/api/process'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Input } from '@/components/ui/input'
import { BlockSkeleton } from '@/components/business/block-skeleton'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { Forbidden } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import { StartApplyDialog } from '@/features/process/start-apply-dialog'
import { categoryGlyph, categoryTone } from '@/features/process/start-draft-meta'

/**
 * 发起流程审批：按分类浏览已发布模型并打开申请模态。
 */
export function ProcessStartPage() {
  const { t } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('all')
  const [selected, setSelected] = useState<FlowDefinitionSummary | null>(null)

  const listQuery = useQuery({
    queryKey: ['process-definitions', 'PUBLISHED', 'start-page'],
    queryFn: () => definitionsApi.listByStatus('PUBLISHED'),
    enabled: canOpen('/process/start'),
  })
  const recentQuery = useQuery({
    queryKey: ['process-instances', 'recent-starts'],
    queryFn: () => instancesApi.recentStarts(12),
    enabled: canOpen('/process/start'),
  })
  const draftsQuery = useQuery({
    queryKey: ['process-start-drafts'],
    queryFn: () => startDraftsApi.list(),
    enabled: canOpen('/process/start'),
  })

  const { data } = listQuery
  const records = useMemo(() => data ?? [], [data])
  const recentKeys = useMemo(
    () => new Set((recentQuery.data ?? []).map((row) => row.defKey)),
    [recentQuery.data]
  )
  const draftCount = draftsQuery.data?.length ?? 0

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return records.filter((row) => {
      if (category !== 'all') {
        const cat = (row.category || '').trim() || '__uncategorized__'
        if (cat !== category) return false
      }
      if (!q) return true
      const hay =
        `${row.title} ${row.defKey} ${row.category ?? ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [records, query, category])

  const categories = useMemo(() => {
    const keys = new Set<string>()
    for (const row of records) {
      keys.add((row.category || '').trim() || '__uncategorized__')
    }
    return [...keys].sort((a, b) => {
      if (a === '__uncategorized__') return 1
      if (b === '__uncategorized__') return -1
      return a.localeCompare(b, 'zh')
    })
  }, [records])

  function categoryLabel(key: string) {
    return key === '__uncategorized__' ? t('process.startUncategorized') : key
  }

  if (!authPending && !canOpen('/process/start')) return <Forbidden />

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('process.startTitle')}
        description={t('process.startSubtitle')}
        badge={
          <span className='inline-flex items-center rounded-full border border-border-light bg-surface-subtle-light px-2.5 py-0.5 font-label-sm text-foreground-muted-light'>
            {t('process.startAvailable', { count: records.length })}
          </span>
        }
        actions={
          <>
            <Link
              to='/process/start/drafts'
              className={buttonVariants({ variant: 'outline' })}
            >
              <MaterialIcon name='draft' size={18} />
              {t('process.startDrafts')}
              {draftCount > 0 ? (
                <span className='rounded-full bg-surface-subtle-light px-1.5 font-label-sm text-[11px] text-foreground-muted-light'>
                  {draftCount}
                </span>
              ) : null}
            </Link>
            <Link
              to='/process/tasks'
              className={buttonVariants({ variant: 'outline' })}
            >
              <MaterialIcon name='history' size={18} />
              {t('process.startMine')}
            </Link>
            <RefreshButton
              onClick={() => {
                void listQuery.refetch()
                void recentQuery.refetch()
                void draftsQuery.refetch()
              }}
              spinning={
                listQuery.isFetching ||
                recentQuery.isFetching ||
                draftsQuery.isFetching
              }
            />
          </>
        }
      />

      <div className='flex flex-col gap-4 rounded-xl border border-border-light bg-surface-light p-3.5 lg:flex-row lg:items-center lg:justify-between'>
        <div className='relative w-full shrink-0 lg:w-72'>
          <MaterialIcon
            name='search'
            size={18}
            className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-muted-light'
          />
          <Input
            value={query}
            placeholder={t('process.startSearch')}
            className='h-9 bg-surface-muted-light pl-9'
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className='flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0'>
          <CategoryTab
            active={category === 'all'}
            label={`${t('process.startAll')} (${records.length})`}
            onClick={() => setCategory('all')}
          />
          {categories.map((key) => (
            <CategoryTab
              key={key}
              active={category === key}
              label={categoryLabel(key)}
              onClick={() => setCategory(key)}
            />
          ))}
        </div>
      </div>

      {listQuery.isPending ? (
        <BlockSkeleton rows={6} className='px-1 py-2' />
      ) : listQuery.isError ? (
        <EmptyPanel
          icon='error'
          title={t('common.error')}
          description={
            listQuery.error instanceof Error
              ? listQuery.error.message
              : undefined
          }
          action={
            <Button
              variant='outline'
              size='sm'
              onClick={() => void listQuery.refetch()}
            >
              {t('common.retry')}
            </Button>
          }
        />
      ) : records.length === 0 ? (
        <EmptyPanel
          title={t('process.startEmpty')}
          action={
            <Link
              to='/process/models'
              className={buttonVariants({ variant: 'default' })}
            >
              {t('nav.processModels')}
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyPanel title={t('process.startEmptyFilter')} />
      ) : (
        <div className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'>
          {filtered.map((row) => (
            <ProcessCard
              key={row.id}
              row={row}
              recent={recentKeys.has(row.defKey)}
              onApply={() => setSelected(row)}
            />
          ))}
        </div>
      )}

      {selected ? (
        <StartApplyDialog
          key={selected.id}
          open
          summary={selected}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </div>
  )
}

function CategoryTab({
  active,
  label,
  onClick,
}: {
  active: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className={cn(
        'shrink-0 rounded-lg px-3 py-1.5 font-label-sm whitespace-nowrap transition-all',
        active
          ? 'bg-primary text-on-primary'
          : 'text-foreground-muted-light hover:bg-surface-muted-light hover:text-foreground-light'
      )}
    >
      {label}
    </button>
  )
}

function ProcessCard({
  row,
  recent,
  onApply,
}: {
  row: FlowDefinitionSummary
  recent?: boolean
  onApply: () => void
}) {
  const { t } = useTranslation()
  const glyph = categoryGlyph(row.category, row.title)
  const tone = categoryTone(row.category)
  return (
    <div className='group flex flex-col justify-between rounded-xl border border-border-light bg-surface-light p-5 transition-all hover:border-secondary/50 hover:shadow-sm'>
      <div>
        <div className='mb-4 flex items-start justify-between gap-3'>
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-lg',
              tone
            )}
          >
            <MaterialIcon name={glyph} size={22} />
          </div>
          <div className='flex items-center gap-2'>
            {row.category ? (
              <span
                className={cn(
                  'inline-flex items-center rounded-md px-2 py-0.5 font-label-sm',
                  tone
                )}
              >
                {row.category}
              </span>
            ) : null}
            {recent ? (
              <span className='inline-flex shrink-0 items-center rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700'>
                {t('process.startRecent')}
              </span>
            ) : null}
          </div>
        </div>
        <h3 className='text-[15px] font-semibold text-foreground-light transition-colors group-hover:text-secondary'>
          {row.title}
        </h3>
        <p className='mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-foreground-muted-light'>
          {row.defKey}
          {row.version ? ` · v${row.version}` : ''}
        </p>
      </div>
      <div className='mt-3 flex items-center justify-between border-t border-border-light pt-3'>
        <span className='text-xs text-foreground-muted-light'>
          {t('process.startNodeCount', { count: row.nodeCount ?? 0 })}
          {' · '}
          {t('process.startFormVersion', { version: row.version })}
        </span>
        <button
          type='button'
          className='inline-flex items-center gap-1 text-xs font-medium text-secondary hover:text-secondary/80'
          onClick={onApply}
        >
          {t('process.startLaunch')}
          <span className='text-[15px]'>→</span>
        </button>
      </div>
    </div>
  )
}
