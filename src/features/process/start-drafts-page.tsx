import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import {
  definitionsApi,
  startDraftsApi,
  type FlowDefinitionSummary,
  type FlowStartDraft,
} from '@/api/process'
import { cn, formatDateTime, parseApiDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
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
import { ProcessFlowPreview } from '@/features/process/process-flow-preview'
import { StartApplyDialog } from '@/features/process/start-apply-dialog'
import { StartDraftDeleteDialog } from '@/features/process/start-draft-delete-dialog'
import {
  categoryGlyph,
  categoryTone,
  formatRelativeTime,
} from '@/features/process/start-draft-meta'

type MethodFilter = 'all' | 'MANUAL' | 'AUTO'
type SortKey = 'time_desc' | 'progress_desc' | 'name_asc'

/**
 * 我的草稿箱：恢复编辑、预览节点与删除未提交申请。
 */
export function ProcessStartDraftsPage() {
  const { t, i18n } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState('all')
  const [method, setMethod] = useState<MethodFilter>('all')
  const [sort, setSort] = useState<SortKey>('time_desc')
  const [editing, setEditing] = useState<{
    summary: FlowDefinitionSummary
    draftId: string
  } | null>(null)
  const [preview, setPreview] = useState<FlowStartDraft | null>(null)
  const [pendingDelete, setPendingDelete] = useState<FlowStartDraft | null>(null)
  const [batchConfirm, setBatchConfirm] = useState(false)

  const allowed = canOpen('/process/start/drafts')
  const draftsQuery = useQuery({
    queryKey: ['process-start-drafts'],
    queryFn: () => startDraftsApi.list(),
    enabled: allowed,
  })
  const defsQuery = useQuery({
    queryKey: ['process-definitions', 'PUBLISHED', 'start-page'],
    queryFn: () => definitionsApi.listByStatus('PUBLISHED'),
    enabled: allowed,
  })
  const previewDetailQuery = useQuery({
    queryKey: ['process-definition', preview?.definitionId],
    queryFn: () => definitionsApi.get(preview!.definitionId!),
    enabled: Boolean(preview?.definitionId),
  })

  const drafts = draftsQuery.data ?? []
  const published = defsQuery.data ?? []

  const categories = useMemo(() => {
    const keys = new Set<string>()
    for (const row of drafts) {
      const cat = (row.category || '').trim()
      if (cat) keys.add(cat)
    }
    return [...keys].sort((a, b) => a.localeCompare(b, 'zh'))
  }, [drafts])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    const rows = drafts.filter((row) => {
      if (category !== 'all' && (row.category || '') !== category) return false
      if (method !== 'all' && row.saveMethod !== method) return false
      if (!q) return true
      const hay =
        `${row.title ?? ''} ${row.defTitle ?? ''} ${row.defKey}`.toLowerCase()
      return hay.includes(q)
    })
    return rows.sort((a, b) => {
      if (sort === 'progress_desc') {
        const pa =
          (a.totalCount ?? 0) === 0
            ? 0
            : (a.filledCount ?? 0) / (a.totalCount ?? 1)
        const pb =
          (b.totalCount ?? 0) === 0
            ? 0
            : (b.filledCount ?? 0) / (b.totalCount ?? 1)
        return pb - pa
      }
      if (sort === 'name_asc') {
        return (a.defTitle || a.defKey).localeCompare(b.defTitle || b.defKey, 'zh')
      }
      return String(b.updateTime ?? '').localeCompare(String(a.updateTime ?? ''))
    })
  }, [drafts, keyword, category, method, sort])

  const remove = useMutation({
    mutationFn: (id: string) => startDraftsApi.remove(id),
    onSuccess: () => {
      toast.success(t('process.draftsDeleted'))
      setPendingDelete(null)
      void queryClient.invalidateQueries({ queryKey: ['process-start-drafts'] })
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  const batchRemove = useMutation({
    mutationFn: () => startDraftsApi.batchDelete(drafts.map((row) => row.id)),
    onSuccess: (count) => {
      toast.success(t('process.draftsBatchDeleted', { count }))
      setBatchConfirm(false)
      void queryClient.invalidateQueries({ queryKey: ['process-start-drafts'] })
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  function openEdit(draft: FlowStartDraft) {
    const summary =
      published.find((row) => row.defKey === draft.defKey) ??
      ({
        id: draft.definitionId || draft.defKey,
        defKey: draft.defKey,
        version: draft.defVersion ?? 0,
        status: 'PUBLISHED',
        title: draft.defTitle || draft.defKey,
        category: draft.category ?? undefined,
      } satisfies FlowDefinitionSummary)
    setEditing({ summary, draftId: draft.id })
  }

  if (!authPending && !allowed) return <Forbidden />

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('process.draftsTitle')}
        description={t('process.draftsSubtitle')}
        badge={
          <span className='inline-flex items-center rounded-full border border-border-light bg-surface-subtle-light px-2.5 py-0.5 font-label-sm text-foreground-muted-light'>
            {t('process.draftsCount', { count: drafts.length })}
          </span>
        }
        actions={
          <>
            <Link
              to='/process/start'
              className={buttonVariants({ variant: 'outline' })}
            >
              ← {t('process.draftsBack')}
            </Link>
            <Button
              variant='ghost'
              className='text-foreground-muted-light hover:bg-status-destructive-bg-light hover:text-status-destructive'
              disabled={drafts.length === 0}
              onClick={() => setBatchConfirm(true)}
            >
              <MaterialIcon name='delete_sweep' size={18} />
              {t('process.draftsBatchClean')}
            </Button>
            <RefreshButton
              onClick={() => void draftsQuery.refetch()}
              spinning={draftsQuery.isFetching}
            />
          </>
        }
      />

      <div className='flex flex-col gap-3 rounded-lg border border-border-light bg-surface-light p-3 lg:flex-row lg:items-center lg:justify-between'>
        <div className='relative min-w-[260px] flex-1'>
          <MaterialIcon
            name='search'
            size={18}
            className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-muted-light'
          />
          <Input
            value={keyword}
            placeholder={t('process.draftsSearch')}
            className='h-9 pl-9'
            onChange={(event) => setKeyword(event.target.value)}
          />
        </div>
        <div className='flex flex-wrap items-center gap-2.5'>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className='h-9 w-[140px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>{t('process.draftsAllCategories')}</SelectItem>
              {categories.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className='inline-flex items-center rounded-lg border border-border-light bg-surface-muted-light p-0.5'>
            {(
              [
                ['all', 'process.draftsMethodAll'],
                ['MANUAL', 'process.draftsMethodManual'],
                ['AUTO', 'process.draftsMethodAuto'],
              ] as const
            ).map(([key, labelKey]) => (
              <button
                key={key}
                type='button'
                className={cn(
                  'rounded-md px-3 py-1 font-label-sm transition-all',
                  method === key
                    ? 'bg-surface-light text-foreground-light shadow-sm'
                    : 'text-foreground-muted-light hover:text-foreground-light'
                )}
                onClick={() => setMethod(key)}
              >
                {t(labelKey)}
              </button>
            ))}
          </div>
          <Select value={sort} onValueChange={(value) => setSort(value as SortKey)}>
            <SelectTrigger className='h-9 w-[160px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='time_desc'>{t('process.draftsSortTime')}</SelectItem>
              <SelectItem value='progress_desc'>
                {t('process.draftsSortProgress')}
              </SelectItem>
              <SelectItem value='name_asc'>{t('process.draftsSortName')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {draftsQuery.isPending ? (
        <BlockSkeleton rows={5} className='px-1 py-2' />
      ) : draftsQuery.isError ? (
        <EmptyPanel
          icon='error'
          title={t('common.error')}
          description={
            draftsQuery.error instanceof Error
              ? draftsQuery.error.message
              : undefined
          }
        />
      ) : drafts.length === 0 ? (
        <EmptyPanel
          title={t('process.draftsEmpty')}
          action={
            <Link
              to='/process/start'
              className={buttonVariants({ variant: 'default' })}
            >
              {t('process.draftsBack')}
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyPanel title={t('process.draftsEmptyFilter')} />
      ) : (
        <div className='flex flex-col gap-3'>
          {filtered.map((draft) => (
            <DraftCard
              key={draft.id}
              draft={draft}
              locale={i18n.language}
              onEdit={() => openEdit(draft)}
              onPreview={() => setPreview(draft)}
              onDelete={() => setPendingDelete(draft)}
            />
          ))}
        </div>
      )}

      <div className='flex items-center gap-2.5 rounded-lg border border-border-light bg-status-info-bg-light px-4 py-3 font-body-sm text-foreground-muted-light'>
        <MaterialIcon
          name='info'
          size={18}
          className='shrink-0 text-status-info'
        />
        <span>{t('process.draftsNotice')}</span>
      </div>

      {editing ? (
        <StartApplyDialog
          key={editing.draftId}
          open
          summary={editing.summary}
          draftId={editing.draftId}
          onClose={() => {
            setEditing(null)
            void draftsQuery.refetch()
          }}
        />
      ) : null}

      <Dialog
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={t('process.draftsPreviewTitle')}
        className='max-w-lg'
      >
        <ProcessFlowPreview
          dsl={previewDetailQuery.data?.dsl}
          emptyText={t('process.startLoadingDetail')}
        />
      </Dialog>

      <StartDraftDeleteDialog
        draft={pendingDelete}
        pending={remove.isPending}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && remove.mutate(pendingDelete.id)}
      />

      <Dialog
        open={batchConfirm}
        onClose={() => setBatchConfirm(false)}
        title={t('process.draftsBatchClean')}
        description={t('process.draftsDeleteHint')}
        footer={
          <>
            <Button variant='outline' onClick={() => setBatchConfirm(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              className='bg-status-destructive text-white hover:bg-status-destructive/90'
              disabled={batchRemove.isPending}
              onClick={() => batchRemove.mutate()}
            >
              {t('process.draftsDeleteConfirm')}
            </Button>
          </>
        }
      >
        <p className='font-body-sm text-foreground-muted-light'>
          {t('process.draftsDeleteBody')}
        </p>
      </Dialog>
    </div>
  )
}

function DraftCard({
  draft,
  locale,
  onEdit,
  onPreview,
  onDelete,
}: {
  draft: FlowStartDraft
  locale: string
  onEdit: () => void
  onPreview: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const untitled = !draft.title?.trim()
  const tone = categoryTone(draft.category ?? undefined)
  const glyph = categoryGlyph(draft.category ?? undefined, draft.defTitle ?? undefined)
  const relative = formatRelativeTime(draft.updateTime, t, parseApiDateTime)
  return (
    <div className='flex flex-col justify-between gap-4 rounded-lg border border-border-light bg-surface-light p-4 transition-colors hover:border-outline-variant lg:flex-row lg:items-center'>
      <div className='flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-start'>
        <div className='flex shrink-0 items-start gap-3 sm:w-64'>
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-lg border border-border-light',
              tone
            )}
          >
            <MaterialIcon name={glyph} size={20} />
          </div>
          <div className='flex min-w-0 flex-col gap-1'>
            <div className='flex flex-wrap items-center gap-1.5'>
              <span className='truncate font-body-md-medium text-foreground-light'>
                {draft.defTitle || draft.defKey}
              </span>
              {draft.defVersion != null ? (
                <span className='rounded bg-surface-subtle-light px-1.5 py-0.5 font-code-sm text-foreground-muted-light'>
                  v{draft.defVersion}
                </span>
              ) : null}
            </div>
            <span
              className={cn(
                'inline-flex w-fit items-center gap-1 rounded-md px-2 py-0.5 font-label-sm',
                draft.saveMethod === 'MANUAL'
                  ? 'bg-surface-subtle-light text-foreground-muted-light'
                  : 'bg-status-warning-bg-light text-status-warning'
              )}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  draft.saveMethod === 'MANUAL'
                    ? 'bg-status-success'
                    : 'bg-status-warning'
                )}
              />
              {draft.saveMethod === 'MANUAL'
                ? t('process.draftsMethodManual')
                : t('process.draftsMethodAuto')}
            </span>
          </div>
        </div>
        <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
          <h2
            className={cn(
              'truncate font-headline-sm',
              untitled
                ? 'text-foreground-muted-light italic'
                : 'text-foreground-light'
            )}
          >
            {untitled ? t('process.draftsUntitled') : draft.title}
          </h2>
          <div className='flex flex-wrap items-center gap-x-3 gap-y-1 font-body-sm text-foreground-muted-light'>
            {draft.summaryText ? <span>{draft.summaryText}</span> : null}
            {draft.summaryText ? <span>·</span> : null}
            <span>
              {t('process.draftsProgress', {
                filled: draft.filledCount ?? 0,
                total: draft.totalCount ?? 0,
              })}
            </span>
            <span>·</span>
            <span>
              {t('process.draftsAttachments', {
                count: draft.attachmentCount ?? 0,
              })}
            </span>
          </div>
          <div className='mt-0.5 flex items-center gap-1.5 font-code-sm text-foreground-muted-light'>
            <MaterialIcon name='schedule' size={14} />
            <span>
              {formatDateTime(draft.updateTime ?? undefined, locale)}
              {relative ? ` · ${relative}` : ''}
            </span>
          </div>
        </div>
      </div>
      <div className='flex shrink-0 items-center gap-2 border-t border-border-light pt-2 lg:border-t-0 lg:pt-0'>
        <Button onClick={onEdit}>{t('process.draftsContinue')}</Button>
        <Button variant='outline' onClick={onPreview}>
          {t('process.draftsPreview')}
        </Button>
        <button
          type='button'
          title={t('process.draftsDelete')}
          className='rounded-lg p-2 text-foreground-muted-light transition-all hover:bg-status-destructive-bg-light hover:text-status-destructive'
          onClick={onDelete}
        >
          <MaterialIcon name='delete' size={20} />
        </button>
      </div>
    </div>
  )
}
