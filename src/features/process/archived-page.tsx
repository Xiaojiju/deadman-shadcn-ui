import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuthority } from '@/api/authority'
import {
  archivesApi,
  definitionsApi,
  type ArchiveSnapshot,
  type FlowArchiveDetail,
  type FlowArchiveSummary,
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
import { parseFormSchema } from '@/features/process/form-schema'
import {
  mapCatalogRoles,
  mapCatalogUsers,
} from '@/features/process/process-assignee-catalog'
import { ProcessAttachmentGallery } from '@/features/process/process-attachment-gallery'
import { ProcessFlowPreview } from '@/features/process/process-flow-preview'
import {
  extractAttachments,
  formatElapsed,
  timelineStepKind,
} from '@/features/process/process-inbox-meta'
import { ProcessReadonlyForm } from '@/features/process/process-readonly-form'
import { parseDraftForm } from '@/features/process/start-draft-meta'

type StatusFilter = 'all' | 'approved' | 'rejected' | 'archived'
type RangeFilter = '30d' | '90d' | '1y' | 'all'

/**
 * 已办与归档：历史单据检索与只读归档详情。
 */
export function ProcessArchivedPage() {
  const { t, i18n } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [category, setCategory] = useState('all')
  const [range, setRange] = useState<RangeFilter>('30d')
  const [selectedId, setSelectedId] = useState<string>()
  const [modelOpen, setModelOpen] = useState(false)
  const allowed = canOpen('/process/archived')

  const listQuery = useQuery({
    queryKey: ['process-archives'],
    queryFn: () =>
      archivesApi.page({
        status: 'COMPLETED,REJECTED',
        current: 1,
        size: 100,
      }),
    enabled: allowed,
  })
  const records = useMemo(
    () => listQuery.data?.records ?? [],
    [listQuery.data?.records]
  )
  const categories = useMemo(() => {
    const keys = new Set<string>()
    for (const row of records) {
      if (row.category?.trim()) keys.add(row.category.trim())
    }
    return [...keys].sort((a, b) => a.localeCompare(b, 'zh'))
  }, [records])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    const now = Date.now()
    const rangeMs =
      range === '30d'
        ? 30 * 86400000
        : range === '90d'
          ? 90 * 86400000
          : range === '1y'
            ? 365 * 86400000
            : 0
    return records.filter((item) => {
      if (status === 'approved' && item.status !== 'COMPLETED') return false
      if (status === 'rejected' && item.status !== 'REJECTED') return false
      if (status === 'archived' && item.status !== 'COMPLETED') return false
      if (category !== 'all' && (item.category || '') !== category) return false
      if (rangeMs > 0) {
        const at = parseApiDateTime(item.archivedAt)?.getTime() ?? 0
        if (at < now - rangeMs) return false
      }
      if (!keyword) return true
      const hay =
        `${item.formTitle ?? ''} ${item.defTitle ?? ''} ${item.archiveNo ?? ''} ${item.bizNo} ${item.starterNickname ?? ''}`.toLowerCase()
      return hay.includes(keyword)
    })
  }, [records, query, status, category, range])

  const selected =
    filtered.find((item) => item.id === selectedId) ?? filtered[0] ?? null

  const detailQuery = useQuery({
    queryKey: ['process-archive', selected?.id],
    queryFn: () => archivesApi.get(selected!.id),
    enabled: allowed && Boolean(selected?.id),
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
  const departmentsQuery = useQuery({
    queryKey: ['departments', 'process-archived'],
    queryFn: () => departmentsApi.list(),
    enabled: allowed && modelOpen,
    staleTime: 60_000,
  })
  const archiveSnap = (detailQuery.data?.snapshot ?? {}) as ArchiveSnapshot
  const modelFormValues = useMemo(
    () => parseDraftForm(archiveSnap.instance?.formJson),
    [archiveSnap.instance?.formJson]
  )
  const modelFormTitle =
    detailQuery.data?.formTitle ||
    selected?.formTitle ||
    definitionQuery.data?.title
  const modelApplicantName =
    detailQuery.data?.starterNickname || selected?.starterNickname

  if (!authPending && !allowed) return <Forbidden />

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('process.archivedTitle')}
        description={t('process.archivedInboxDesc')}
        badge={
          <span className='inline-flex items-center gap-1.5 rounded-lg border border-border-light bg-surface-light px-3 py-1.5 font-label-sm text-foreground-muted-light'>
            <MaterialIcon
              name='inventory_2'
              size={16}
              className='text-secondary'
            />
            {t('process.archivedTotal', {
              count: Number(listQuery.data?.total ?? records.length),
            })}
          </span>
        }
        actions={
          <RefreshButton
            spinning={listQuery.isFetching}
            onClick={() => {
              void listQuery.refetch()
              void detailQuery.refetch()
            }}
          />
        }
      />

      <div className='flex flex-col gap-3 rounded-lg border border-border-light bg-surface-light p-3 shadow-xs lg:flex-row lg:items-center lg:justify-between'>
        <div className='flex items-center gap-1 rounded-md border border-border-light bg-surface-muted-light p-1'>
          {(
            [
              [
                'all',
                t('process.archivedFilterAll', { count: records.length }),
              ],
              ['approved', t('process.archivedApproved')],
              ['rejected', t('process.archivedRejected')],
              ['archived', t('process.archivedArchived')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type='button'
              onClick={() => setStatus(id)}
              className={cn(
                'rounded px-3 py-1 font-label-sm transition-all',
                status === id
                  ? 'bg-surface-light font-semibold text-foreground-light shadow-xs'
                  : 'text-foreground-muted-light hover:text-foreground-light'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className='flex flex-wrap items-center gap-2.5'>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className='h-9 min-w-40'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>
                {t('process.archivedCategoryAll')}
              </SelectItem>
              {categories.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={range}
            onValueChange={(value) => setRange(value as RangeFilter)}
          >
            <SelectTrigger className='h-9 min-w-44'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='30d'>
                {t('process.archivedRange30')}
              </SelectItem>
              <SelectItem value='90d'>
                {t('process.archivedRange90')}
              </SelectItem>
              <SelectItem value='1y'>{t('process.archivedRange1y')}</SelectItem>
              <SelectItem value='all'>
                {t('process.archivedRangeAll')}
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
              placeholder={t('process.archivedSearch')}
              className='h-9 pl-9'
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
      </div>

      <SplitLayout>
        <SplitListPanel>
          <SplitListHeader
            title={t('process.archivedListTitle')}
            extra={t('process.archivedListSort')}
          />
          <SplitListBody>
            {listQuery.isLoading ? (
              <div className='p-4'>
                <BlockSkeleton rows={5} />
              </div>
            ) : filtered.length === 0 ? (
              <div className='p-4'>
                <EmptyPanel
                  dense
                  icon='inventory_2'
                  title={t('process.archivedEmpty')}
                />
              </div>
            ) : (
              filtered.map((item) => (
                <ArchiveRow
                  key={item.id}
                  item={item}
                  active={selected?.id === item.id}
                  locale={i18n.language}
                  onSelect={() => setSelectedId(item.id)}
                />
              ))
            )}
          </SplitListBody>
        </SplitListPanel>

        <SplitMain>
          {selected ? (
            <ArchiveDetail
              summary={selected}
              detail={detailQuery.data}
              formSchemaJson={definitionQuery.data?.formSchemaJson}
              loading={detailQuery.isLoading || definitionQuery.isLoading}
              locale={i18n.language}
              onOpenModel={() => setModelOpen(true)}
            />
          ) : (
            <EmptyPanel
              icon='inventory_2'
              title={t('process.archivedEmpty')}
              description={t('process.archivedPickHint')}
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
          formTitle={modelFormTitle || undefined}
          applicant={
            modelApplicantName ? { name: modelApplicantName } : undefined
          }
          users={catalogQuery.data?.users ?? []}
          roles={catalogQuery.data?.roles ?? []}
          departments={departmentsQuery.data ?? []}
          formValues={modelFormValues}
          emptyText={t('process.startLoadingDetail')}
        />
      </Dialog>
    </div>
  )
}

function ArchiveRow({
  item,
  active,
  locale,
  onSelect,
}: {
  item: FlowArchiveSummary
  active: boolean
  locale: string
  onSelect: () => void
}) {
  const { t } = useTranslation()
  return (
    <button
      type='button'
      onClick={onSelect}
      className={splitListItemClass(active)}
    >
      <div className='mb-1.5 flex items-start justify-between gap-2'>
        <span className='line-clamp-1 font-body-md-medium text-foreground-light'>
          {item.formTitle || item.defTitle || item.defKey}
        </span>
        <StatusPill status={item.status} archived />
      </div>
      <div className='mb-2.5 flex items-center gap-2 font-body-sm text-foreground-muted-light'>
        <span className='rounded border border-border-light bg-surface-light px-1.5 py-0.5 font-label-sm'>
          {item.category || item.defTitle || t('process.startUncategorized')}
        </span>
        <span>·</span>
        <span>
          {t('process.archivedStarter', {
            name: item.starterNickname || t('common.dash'),
          })}
        </span>
      </div>
      <div className='flex items-center justify-between font-label-sm text-foreground-muted-light'>
        <span className='inline-flex items-center gap-1'>
          <MaterialIcon name='schedule' size={14} />
          {formatDateTime(item.archivedAt, locale)}
        </span>
        <span>
          {t('process.archivedDuration', {
            duration:
              formatElapsed(item.startedAt, item.endedAt) || t('common.dash'),
          })}
        </span>
      </div>
    </button>
  )
}

function ArchiveDetail({
  summary,
  detail,
  formSchemaJson,
  loading,
  locale,
  onOpenModel,
}: {
  summary: FlowArchiveSummary
  detail?: FlowArchiveDetail
  formSchemaJson?: string | null
  loading: boolean
  locale: string
  onOpenModel: () => void
}) {
  const { t } = useTranslation()
  const snap = (detail?.snapshot ?? {}) as ArchiveSnapshot
  const schema = parseFormSchema(formSchemaJson)
  const attachments = extractAttachments(
    snap.instance?.formJson,
    detail?.formFields,
    schema
  )
  const timeline = [...(snap.timeline ?? [])].reverse()
  const title =
    detail?.formTitle ||
    summary.formTitle ||
    snap.definition?.title ||
    summary.defTitle ||
    summary.defKey
  const hash = detail?.contentHash
  const hashLabel = hash
    ? `SHA256: ${hash.slice(0, 6)}...${hash.slice(-4)}`
    : t('common.dash')

  function exportPdf() {
    const win = window.open(
      '',
      '_blank',
      'noopener,noreferrer,width=900,height=700'
    )
    if (!win) return
    const rows = (detail?.formFields ?? [])
      .map(
        (field) =>
          `<tr><th>${escapeHtml(field.label)}</th><td>${escapeHtml(field.displayValue || '—')}</td></tr>`
      )
      .join('')
    win.document
      .write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
      <style>body{font-family:sans-serif;padding:24px;color:#0f172a}h1{font-size:20px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #e2e8f0;padding:8px;text-align:left}th{width:180px;background:#f8fafc}</style>
      </head><body>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(detail?.archiveNo || summary.archiveNo || '')} · ${escapeHtml(hashLabel)}</p>
      <table>${rows}</table>
      </body></html>`)
    win.document.close()
    win.focus()
    win.print()
  }

  return (
    <div className='flex min-h-[680px] flex-col overflow-hidden rounded-lg border border-border-light bg-surface-light'>
      <div className='border-b border-border-light p-6'>
        <div className='flex flex-wrap items-start justify-between gap-4'>
          <div className='flex flex-col gap-2'>
            <div className='flex items-center gap-2.5'>
              <StatusPill status={summary.status} archived />
              <span className='rounded border border-border-light bg-surface-muted-light px-2 py-0.5 font-code-sm text-foreground-muted-light'>
                {t('process.archivedNo', {
                  no: detail?.archiveNo || summary.archiveNo || summary.bizNo,
                })}
              </span>
            </div>
            <h2 className='font-headline-md text-foreground-light'>{title}</h2>
          </div>
          <div className='flex flex-col items-end gap-1 text-right'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('process.archivedAt')}
            </span>
            <span className='font-code-sm font-medium text-foreground-light'>
              {formatDateTime(detail?.archivedAt || summary.archivedAt, locale)}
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
            {t('process.archivedFormTitle')}
          </h3>
          <ProcessReadonlyForm
            formJson={snap.instance?.formJson}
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
              {t('process.archivedAttachments')}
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
            {t('process.archivedTimeline')}
          </h3>
          {loading ? (
            <BlockSkeleton rows={4} className='p-0' />
          ) : (
            <div className='relative flex flex-col gap-5 pl-6 before:absolute before:top-2 before:bottom-2 before:left-[9px] before:w-px before:bg-border-light'>
              <div className='relative flex flex-col gap-1'>
                <span className='absolute top-1 -left-6 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-status-success bg-status-success-bg-light'>
                  <span className='h-2 w-2 rounded-full bg-status-success' />
                </span>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='flex items-center gap-2'>
                    <span className='font-body-md-medium text-foreground-light'>
                      {t('process.archivedAuto')}
                    </span>
                    <span className='rounded bg-status-success-bg-light px-2 py-0.5 font-label-sm text-status-success'>
                      {t('process.archivedArchived')}
                    </span>
                  </div>
                  <span className='font-code-sm text-foreground-muted-light'>
                    {formatDateTime(
                      detail?.archivedAt || summary.archivedAt,
                      locale
                    )}
                  </span>
                </div>
                <p className='font-body-sm text-foreground-muted-light'>
                  {t('process.archivedAutoHint')}
                </p>
              </div>
              {timeline.map((step, index) => {
                const kind = timelineStepKind(step)
                return (
                  <div
                    key={step.taskId || `${step.nodeCode}-${index}`}
                    className='relative flex flex-col gap-1'
                  >
                    <span className='absolute top-1 -left-6 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-secondary bg-surface-light'>
                      <span className='h-2 w-2 rounded-full bg-secondary' />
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
                        {kind === 'cc' ? (
                          <span className='rounded border border-border-light bg-surface-muted-light px-2 py-0.5 font-label-sm text-foreground-muted-light'>
                            {t('process.inboxCcBadge')}
                          </span>
                        ) : null}
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 font-label-sm',
                            step.status === 'REJECTED'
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
                              : step.status === 'REJECTED'
                                ? t('process.inboxReject')
                                : t('process.archivedAgree')}
                        </span>
                      </div>
                      <span className='font-code-sm text-foreground-muted-light'>
                        {formatDateTime(
                          step.completedAt || step.createTime || undefined,
                          locale
                        )}
                      </span>
                    </div>
                    {step.comment ? (
                      <div className='mt-1 rounded-md border border-border-light bg-surface-muted-light p-2.5 font-body-sm text-foreground-light'>
                        {t('process.archivedComment', {
                          comment: step.comment,
                        })}
                      </div>
                    ) : null}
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
                      {snap.instance?.starterNickname ||
                        summary.starterNickname ||
                        t('common.dash')}
                    </span>
                    <span className='rounded border border-border-light bg-surface-muted-light px-2 py-0.5 font-label-sm text-foreground-muted-light'>
                      {t('process.archivedStarted')}
                    </span>
                  </div>
                  <span className='font-code-sm text-foreground-muted-light'>
                    {formatDateTime(
                      snap.instance?.startedAt ||
                        summary.startedAt ||
                        undefined,
                      locale
                    )}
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

      <div className='mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-border-light bg-surface-muted-light px-6 py-4'>
        <div className='flex items-center gap-2 font-label-sm text-foreground-muted-light'>
          <MaterialIcon
            name='verified_user'
            size={18}
            className='text-status-success'
          />
          <span>{t('process.archivedHashLabel')}</span>
          <code className='rounded border border-border-light bg-surface-light px-2 py-0.5 font-code-sm text-foreground-light'>
            {hashLabel}
          </code>
        </div>
        <div className='flex items-center gap-2.5'>
          <Button variant='outline' onClick={onOpenModel}>
            <MaterialIcon name='schema' size={18} />
            {t('process.archivedViewModel')}
          </Button>
          <Button onClick={exportPdf}>
            <MaterialIcon name='picture_as_pdf' size={18} />
            {t('process.archivedExportPdf')}
          </Button>
        </div>
      </div>
    </div>
  )
}

function StatusPill({
  status,
  archived,
}: {
  status: string
  archived?: boolean
}) {
  const { t } = useTranslation()
  if (status === 'REJECTED') {
    return (
      <span className='inline-flex shrink-0 items-center rounded-md bg-status-destructive-bg-light px-2 py-0.5 font-label-sm text-status-destructive'>
        {t('process.archivedRejected')}
      </span>
    )
  }
  return (
    <span className='inline-flex shrink-0 items-center gap-1 rounded-md bg-status-success-bg-light px-2 py-0.5 font-label-sm text-status-success'>
      {archived ? <MaterialIcon name='check_circle' size={14} /> : null}
      {archived ? t('process.archivedArchived') : t('process.archivedApproved')}
    </span>
  )
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
