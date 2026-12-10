import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { auditApi } from '@/api/audit'
import { useAuthority } from '@/api/authority'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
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
import { PageHeader } from '@/components/business/page-header'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import { SurfaceCard } from '@/components/business/surface-card'

const PAGE_SIZE = 10
const ALL_TYPES = 'ALL'

const RESOURCE_OPTIONS = [
  { id: ALL_TYPES, labelKey: 'audit.filterAll' },
  { id: 'role', labelKey: 'audit.typeRole' },
  { id: 'department', labelKey: 'audit.typeDepartment' },
  { id: 'position', labelKey: 'audit.typePosition' },
] as const

export function AuditPage() {
  const { t, i18n } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const [page, setPage] = useState(1)
  const [keyword, setKeyword] = useState('')
  const [draftKeyword, setDraftKeyword] = useState('')
  const [resourceType, setResourceType] = useState(ALL_TYPES)
  const allowed = canOpen('/system/audit')

  const query = useQuery({
    queryKey: ['admin-changes', page, PAGE_SIZE, keyword, resourceType],
    queryFn: () =>
      auditApi.page({
        current: page,
        size: PAGE_SIZE,
        keyword: keyword || undefined,
        resourceType: resourceType === ALL_TYPES ? undefined : resourceType,
      }),
    enabled: allowed,
  })

  const records = query.data?.records ?? []
  const total = Number(query.data?.total ?? 0)
  const locale = i18n.language === 'en' ? 'en' : 'zh-CN'

  const typeLabel = useMemo(
    () =>
      Object.fromEntries(
        RESOURCE_OPTIONS.map((item) => [item.id, t(item.labelKey)])
      ) as Record<string, string>,
    [t]
  )

  if (authPending) return <PageStatus loading />
  if (!allowed) return <Forbidden />

  return (
    <div className='flex flex-col gap-space-lg'>
      <PageHeader
        title={t('audit.title')}
        badge={<Badge>{t('audit.badge')}</Badge>}
        description={t('audit.desc')}
        actions={
          <RefreshButton
            spinning={query.isFetching}
            onClick={() => void query.refetch()}
          />
        }
      />

      <SurfaceCard className='flex flex-col gap-3 p-3.5 shadow-sm sm:flex-row sm:items-center'>
        <div className='relative min-w-0 flex-1'>
          <MaterialIcon
            name='search'
            size={18}
            className='pointer-events-none absolute top-2.5 left-2.5 text-foreground-muted-light'
          />
          <Input
            value={draftKeyword}
            placeholder={t('audit.search')}
            className='h-9 border-input bg-transparent pl-9 shadow-none'
            onChange={(event) => setDraftKeyword(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              setKeyword(draftKeyword.trim())
              setPage(1)
            }}
          />
        </div>
        <Select
          value={resourceType}
          onValueChange={(value) => {
            setResourceType(value ?? ALL_TYPES)
            setPage(1)
          }}
        >
          <SelectTrigger className='h-9 w-full border-input bg-transparent shadow-none sm:w-48'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RESOURCE_OPTIONS.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {t(item.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SurfaceCard>

      <SurfaceCard className='overflow-hidden shadow-sm'>
        {query.isPending ? (
          <div className='p-8'>
            <EmptyPanel
              dense
              icon='hourglass_empty'
              title={t('common.loading')}
            />
          </div>
        ) : records.length === 0 ? (
          <div className='p-8'>
            <EmptyPanel
              icon='policy'
              title={t('audit.empty')}
              description={t('audit.emptyHint')}
            />
          </div>
        ) : (
          <ul className='divide-y divide-border-light/60'>
            {records.map((item) => (
              <li
                key={item.id}
                className='flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between'
              >
                <div className='min-w-0 flex-1 space-y-1.5'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 font-label-sm',
                        'bg-surface-container-low text-on-surface-variant'
                      )}
                    >
                      {typeLabel[item.resourceType] ?? item.resourceType}
                    </span>
                    <span className='font-body-md-medium text-on-surface'>
                      {item.resourceName || item.resourceCode || '—'}
                    </span>
                    {item.resourceCode ? (
                      <span className='font-code-sm text-foreground-muted-light'>
                        {item.resourceCode}
                      </span>
                    ) : null}
                  </div>
                  <p className='font-body-sm text-on-surface-variant'>
                    {t('audit.actionLabel')}: {item.action}
                    {item.changesJson ? ` · ${item.changesJson}` : ''}
                  </p>
                  <p className='font-label-sm text-foreground-muted-light'>
                    {item.actor || t('audit.unknownActor')}
                    {item.ip ? ` · ${item.ip}` : ''}
                  </p>
                </div>
                <time className='shrink-0 font-code-sm text-foreground-muted-light'>
                  {formatDateTime(item.createTime ?? undefined, locale) || '—'}
                </time>
              </li>
            ))}
          </ul>
        )}
        <div className='border-t border-border-light/60 px-3 py-2'>
          <AppPagination
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={setPage}
          />
        </div>
      </SurfaceCard>
    </div>
  )
}
