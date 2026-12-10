import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useAuthority } from '@/api/authority'
import { definitionsApi, type FlowDefinitionSummary } from '@/api/process'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Input } from '@/components/ui/input'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import { StartApplyDialog } from '@/features/process/start-apply-dialog'

/** 后端 PageParam 单页上限 100，分页拉齐全部已发布定义。 */
const PAGE_SIZE = 100

/** 按分类关键词映射卡片图标。 */
function categoryGlyph(category?: string, title?: string) {
  const hay = `${category ?? ''} ${title ?? ''}`.toLowerCase()
  if (/采购|资产|procure|asset|购物/.test(hay)) return 'shopping_cart_checkout'
  if (/安全|权限|堡垒|防火墙|sec|security/.test(hay)) return 'security'
  if (/财务|报销|法务|合同|fin|legal|expense/.test(hay)) return 'receipt_long'
  if (/人事|行政|请假|出差|hr|leave/.test(hay)) return 'badge'
  if (/key|特权/.test(hay)) return 'key'
  if (/设备|devices/.test(hay)) return 'devices'
  return 'account_tree'
}

/** 拉取全部已发布定义（遵守 size≤100）。 */
async function fetchPublishedDefinitions() {
  const records: FlowDefinitionSummary[] = []
  for (let current = 1; ; current += 1) {
    const page = await definitionsApi.page({
      status: 'PUBLISHED',
      current,
      size: PAGE_SIZE,
    })
    records.push(...(page.records ?? []))
    const total = Number(page.total ?? 0)
    if (!page.records?.length || records.length >= total) break
  }
  return records
}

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
    queryFn: fetchPublishedDefinitions,
    enabled: canOpen('/process/start'),
  })

  const { data } = listQuery
  const records = useMemo(() => data ?? [], [data])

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
    const counts = new Map<string, number>()
    for (const row of records) {
      const key = (row.category || '').trim() || '__uncategorized__'
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => {
      if (a[0] === '__uncategorized__') return 1
      if (b[0] === '__uncategorized__') return -1
      return a[0].localeCompare(b[0], 'zh')
    })
  }, [records])

  const grouped = useMemo(() => {
    const map = new Map<string, FlowDefinitionSummary[]>()
    for (const row of filtered) {
      const key = (row.category || '').trim() || '__uncategorized__'
      const list = map.get(key) ?? []
      list.push(row)
      map.set(key, list)
    }
    return [...map.entries()].sort((a, b) => {
      if (a[0] === '__uncategorized__') return 1
      if (b[0] === '__uncategorized__') return -1
      return a[0].localeCompare(b[0], 'zh')
    })
  }, [filtered])

  function categoryLabel(key: string) {
    return key === '__uncategorized__' ? t('process.startUncategorized') : key
  }

  if (authPending) return <PageStatus loading />
  if (!canOpen('/process/start')) return <Forbidden />

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('process.startTitle')}
        description={t('process.startSubtitle')}
        actions={
          <>
            <div className='relative w-full sm:w-64'>
              <MaterialIcon
                name='search'
                size={18}
                className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-muted-light'
              />
              <Input
                value={query}
                placeholder={t('process.startSearch')}
                className='pl-9'
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <Link
              to='/process/tasks'
              className={buttonVariants({ variant: 'outline' })}
            >
              <MaterialIcon name='history' size={18} />
              {t('process.startMine')}
            </Link>
            <RefreshButton
              onClick={() => void listQuery.refetch()}
              spinning={listQuery.isFetching}
            />
          </>
        }
      />

      <div className='flex items-center gap-2 overflow-x-auto border-b border-border-light pb-2'>
        <CategoryTab
          active={category === 'all'}
          label={t('process.startAll')}
          count={records.length}
          onClick={() => setCategory('all')}
        />
        {categories.map(([key, count]) => (
          <CategoryTab
            key={key}
            active={category === key}
            label={categoryLabel(key)}
            count={count}
            onClick={() => setCategory(key)}
          />
        ))}
      </div>

      {listQuery.isPending ? (
        <p className='px-1 py-10 font-body-sm text-foreground-muted-light'>
          {t('common.loading')}
        </p>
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
        <div className='space-y-5'>
          {grouped.map(([key, rows]) => (
            <section key={key}>
              <div className='mb-2.5 flex items-center gap-2'>
                <span className='h-3.5 w-1 rounded-full bg-secondary' />
                <h2 className='font-label-md font-semibold text-on-surface'>
                  {categoryLabel(key)}
                </h2>
                <span className='rounded-full bg-surface-subtle-light px-1.5 py-0.5 font-label-sm text-[11px] text-foreground-muted-light'>
                  {rows.length}
                </span>
              </div>
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
                {rows.map((row, index) => (
                  <ProcessCard
                    key={row.id}
                    row={row}
                    featured={index === 0 && category === 'all' && !query}
                    onApply={() => setSelected(row)}
                  />
                ))}
              </div>
            </section>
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
  count,
  onClick,
}: {
  active: boolean
  label: string
  count: number
  onClick: () => void
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className={cn(
        'rounded-full px-3.5 py-1.5 font-label-md whitespace-nowrap transition-all',
        active
          ? 'bg-primary text-on-primary'
          : 'text-foreground-muted-light hover:bg-surface-subtle-light hover:text-foreground-light'
      )}
    >
      {label}
      <span
        className={cn('ml-1 text-[12px]', active ? 'opacity-80' : 'opacity-70')}
      >
        {count}
      </span>
    </button>
  )
}

function ProcessCard({
  row,
  featured,
  onApply,
}: {
  row: FlowDefinitionSummary
  featured?: boolean
  onApply: () => void
}) {
  const { t } = useTranslation()
  const glyph = categoryGlyph(row.category, row.title)
  return (
    <div className='flex flex-col justify-between rounded-lg border border-border-light bg-surface-light p-3 transition-all hover:border-secondary/60 hover:shadow-sm'>
      <div>
        <div className='mb-2 flex items-start justify-between gap-2'>
          <div
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-md',
              featured
                ? 'bg-secondary-fixed/40 text-secondary'
                : 'bg-surface-subtle-light text-foreground-light'
            )}
          >
            <MaterialIcon name={glyph} size={18} />
          </div>
          <span className='rounded-full bg-status-success-bg-light px-1.5 py-0.5 font-label-sm text-[10px] text-status-success'>
            {t('process.startPublished')}
          </span>
        </div>
        <h3 className='line-clamp-1 font-body-md-medium font-semibold text-foreground-light'>
          {row.title}
        </h3>
        <div className='mt-0.5 truncate font-code-sm text-[11px] text-foreground-muted-light'>
          {row.defKey}
        </div>
        <p className='mt-1.5 truncate font-label-sm text-foreground-muted-light'>
          {row.category
            ? `${row.category} · v${row.version}`
            : t('process.startFormVersion', { version: row.version })}
        </p>
      </div>
      <div className='mt-2.5 flex items-center justify-end border-t border-border-light pt-2'>
        <Button
          size='sm'
          className='h-7 px-2.5 text-[12px]'
          variant={featured ? 'default' : 'outline'}
          onClick={onApply}
        >
          {t('process.startApply')}
          <MaterialIcon name='arrow_forward' size={14} />
        </Button>
      </div>
    </div>
  )
}
