import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { inboxApi, type NotificationDraft } from '@/api/notifications'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { BlockSkeleton } from '@/components/business/block-skeleton'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MarkdownBody } from '@/components/business/markdown-body'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { Forbidden } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import { SurfaceCard } from '@/components/business/surface-card'

function audienceLabel(
  targetType: number | undefined,
  t: (key: string) => string
) {
  switch (targetType) {
    case 1:
      return t('messages.users')
    case 2:
      return t('messages.departments')
    case 3:
      return t('messages.positions')
    case 4:
      return t('messages.everyone')
    default:
      return t('common.dash')
  }
}

export function DraftsPage() {
  const { t, i18n } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const [keyword, setKeyword] = useState('')
  const [activeId, setActiveId] = useState<string>()
  const [pendingDelete, setPendingDelete] = useState<NotificationDraft | null>(
    null
  )
  const allowed = canOpen('/messages/drafts')

  const query = useQuery({
    queryKey: ['notification-drafts'],
    queryFn: () => inboxApi.drafts(),
    retry: false,
    enabled: allowed,
  })

  const remove = useMutation({
    mutationFn: (id: string) => inboxApi.deleteDraft(id),
    onSuccess: () => {
      toast.success(t('messages.draftDeleted'))
      setPendingDelete(null)
      void queryClient.invalidateQueries({ queryKey: ['notification-drafts'] })
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : t('common.error')),
  })

  const items = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    const rows = query.data ?? []
    return rows.filter(
      (item) => !q || `${item.title} ${item.content}`.toLowerCase().includes(q)
    )
  }, [keyword, query.data])

  const active = items.find((item) => item.id === activeId) ?? items[0]

  if (!authPending && !allowed) return <Forbidden />

  return (
    <div className='flex flex-col gap-space-lg'>
      <PageHeader
        title={t('messages.drafts')}
        badge={
          <Badge className='rounded-full bg-surface-container-high font-code-sm text-on-surface-variant'>
            {t('messages.draftsBadge')}
          </Badge>
        }
        description={t('messages.draftsSubtitle')}
        actions={
          <>
            <RefreshButton
              spinning={query.isFetching}
              label={t('common.refresh')}
              onClick={() => void query.refetch()}
            />
            <Link
              to='/messages/inbox'
              className='inline-flex h-9 items-center rounded-lg border border-border-light bg-surface-container-lowest px-3.5 font-body-sm text-on-surface hover:bg-surface-subtle-light'
            >
              {t('messages.backUnread')}
            </Link>
            <Link
              to='/messages/compose'
              className='inline-flex h-9 items-center rounded-lg bg-secondary px-3.5 font-body-sm text-on-secondary shadow-sm hover:bg-secondary-container'
            >
              + {t('messages.composeCta')}
            </Link>
          </>
        }
      />

      <div className='grid grid-cols-1 items-start gap-space-md lg:grid-cols-12'>
        <SurfaceCard className='flex flex-col gap-0 p-0 lg:col-span-4'>
          <div className='flex flex-col gap-3 border-b border-border-light/60 px-4 py-3'>
            <div className='font-headline-sm text-foreground-light'>
              {t('messages.drafts')}
            </div>
            <Input
              className='h-9 rounded-lg border-input bg-transparent focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20'
              value={keyword}
              placeholder={t('messages.searchPlaceholder')}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </div>
          <div className='flex flex-col gap-1.5 p-2'>
            {query.isPending ? (
              <BlockSkeleton rows={5} className='p-2' />
            ) : items.length === 0 ? (
              <EmptyPanel
                dense
                title={t('messages.draftsEmpty')}
                description={t('messages.draftsEmptyHint')}
              />
            ) : (
              items.map((item) => {
                const selected = active?.id === item.id
                return (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => setActiveId(item.id)}
                    className={cn(
                      'group relative block w-full rounded-lg p-3.5 text-left transition-all',
                      selected
                        ? 'bg-surface-container-high/60'
                        : 'bg-surface-container-lowest hover:bg-surface-subtle-light'
                    )}
                  >
                    <div className='line-clamp-1 font-body-md-medium text-on-surface group-hover:text-secondary'>
                      {item.title}
                    </div>
                    <div className='mt-1 line-clamp-2 font-label-sm text-foreground-muted-light'>
                      {item.content || t('messages.draftNoBody')}
                    </div>
                    <div className='mt-2 flex flex-wrap items-center gap-2 font-code-sm text-[11px] text-foreground-muted-light'>
                      <span>
                        {formatDateTime(
                          item.updateTime || item.createTime,
                          i18n.language
                        )}
                      </span>
                      <span>·</span>
                      <span>{audienceLabel(item.targetType, t)}</span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </SurfaceCard>

        <SurfaceCard className='min-h-105 lg:col-span-8'>
          {query.isPending && !active ? (
            <BlockSkeleton rows={8} />
          ) : !active ? (
            <EmptyPanel
              title={t('messages.draftsEmpty')}
              description={t('messages.draftsEmptyHint')}
            />
          ) : (
            <div className='flex flex-col gap-4'>
              <div className='flex flex-wrap items-start justify-between gap-3'>
                <div className='min-w-0'>
                  <h2 className='font-headline-sm text-on-surface'>
                    {active.title}
                  </h2>
                  <p className='mt-1 font-label-sm text-foreground-muted-light'>
                    {t('messages.draftUpdatedAt')}{' '}
                    {formatDateTime(
                      active.updateTime || active.createTime,
                      i18n.language
                    )}
                    {' · '}
                    {audienceLabel(active.targetType, t)}
                  </p>
                </div>
                <div className='flex flex-wrap gap-2'>
                  <Link
                    to='/messages/compose'
                    search={{ draftId: active.id }}
                    className='inline-flex h-9 items-center gap-1.5 rounded-md bg-secondary px-3 font-body-sm text-on-secondary'
                  >
                    <MaterialIcon name='edit' size={16} />
                    {t('messages.continueEdit')}
                  </Link>
                  <Button
                    variant='secondary'
                    className='h-9'
                    onClick={() => setPendingDelete(active)}
                  >
                    <MaterialIcon name='delete' size={16} />
                    {t('common.delete')}
                  </Button>
                </div>
              </div>
              <MarkdownBody content={active.content || ''} />
            </div>
          )}
        </SurfaceCard>
      </div>

      <Dialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title={t('messages.deleteDraftTitle')}
        description={t('messages.deleteDraftHint', {
          title: pendingDelete?.title ?? '',
        })}
        footer={
          <>
            <Button variant='secondary' onClick={() => setPendingDelete(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant='destructive'
              isLoading={remove.isPending}
              onClick={() => {
                if (pendingDelete) remove.mutate(pendingDelete.id)
              }}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className='font-body-sm text-foreground-muted-light'>
          {t('messages.deleteDraftBody')}
        </p>
      </Dialog>
    </div>
  )
}
