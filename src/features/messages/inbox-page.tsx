import { useDeferredValue, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { inboxApi, type InboxMessage } from '@/api/notifications'
import { DEMO_INBOX, type DemoInbox } from '@/lib/demo-seed'
import { cn, formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { AppPagination } from '@/components/business/app-pagination'
import { ConfirmDialog } from '@/components/business/confirm-dialog'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MarkdownBody } from '@/components/business/markdown-body'
import { MaterialIcon } from '@/components/business/material-icon'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import { SurfaceCard } from '@/components/business/surface-card'
import { UserIdentity } from '@/components/business/user-identity'
import { userDisplayName, type UserIdentityData } from '@/components/business/user-identity-data'

type Filter = 'all' | 'unread' | 'notice' | 'todo'
type MailCategory = 'notice' | 'todo' | 'system'

type Mail = {
  id: string
  unread: boolean
  category: MailCategory
  tag: string
  title: string
  snippet: string
  from: string
  senderId?: string
  sender?: UserIdentityData
  timeLabel: string
  delivered: string
  email?: string
  priority?: string
  body: string
  paragraphs: string[]
  /** 详情里的完整投递范围（可含人数） */
  scope: string
  /** 列表脚标：全员广播 / 指定部门 / 指定职位 / 指定用户 */
  scopeBadge: string
  attachment?: { name: string; meta: string }
}

const PAGE_SIZE = 10

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'messages.filterAll' },
  { id: 'unread', label: 'messages.filterUnread' },
  { id: 'notice', label: 'messages.filterNotice' },
  { id: 'todo', label: 'messages.filterTodo' },
]

function filterToQuery(filter: Filter): {
  readStatus?: 0 | 1
  category?: 'notice' | 'todo'
} {
  if (filter === 'unread') return { readStatus: 0 }
  if (filter === 'notice') return { category: 'notice' }
  if (filter === 'todo') return { category: 'todo' }
  return {}
}

const SCOPE_LABEL: Record<number, string> = {
  1: '指定用户',
  2: '指定部门',
  3: '指定职位',
  4: '全员广播',
}

function fromDemo(item: DemoInbox): Mail {
  const featured = item.id === 'm1'
  return {
    id: item.id,
    unread: item.unread,
    category: item.category,
    tag: item.tag,
    title: item.title,
    snippet: item.snippet,
    from: item.from,
    sender: { name: item.from },
    timeLabel: item.time,
    delivered: featured ? '2026-10-23 10:15:24 (CST)' : item.time,
    email: featured ? 'ops_sec@corp.internal' : undefined,
    priority: item.priority,
    body: item.body.join('\n\n'),
    paragraphs: item.body,
    scope: featured
      ? '全员广播（共投递 1,280 人）'
      : item.category === 'todo'
        ? '指定用户'
        : item.category === 'notice'
          ? '全员广播'
          : '指定部门',
    scopeBadge:
      item.category === 'todo'
        ? '指定用户'
        : item.category === 'system' && !featured
          ? '指定部门'
          : '全员广播',
    attachment: featured
      ? {
          name: '2026Q4_核心数据库平滑升级窗口实施方案.pdf',
          meta: '2.4 MB · 运维团队签字版本',
        }
      : undefined,
  }
}

function fromApi(message: InboxMessage, locale: string): Mail {
  const category: MailCategory =
    message.category === 'todo'
      ? 'todo'
      : message.category === 'notice'
        ? 'notice'
        : 'system'
  const paragraphs = message.body.split(/\n+/).filter(Boolean)
  const scopeBase = message.targetType
    ? (SCOPE_LABEL[message.targetType] ?? '收件箱')
    : '收件箱'
  const scope = message.recipientCount
    ? `${scopeBase}（共投递 ${message.recipientCount} 人）`
    : scopeBase
  const sender: UserIdentityData | undefined = message.sender
    ? {
        name: message.sender.name,
        username: message.sender.username,
        code: message.sender.code,
        avatarUrl: message.sender.avatarUrl,
        department: message.sender.department,
        position: message.sender.position,
      }
    : undefined
  return {
    id: message.id,
    unread: message.unread,
    category,
    tag: '',
    title: message.title,
    snippet: message.body.replace(/\s+/g, ' ').slice(0, 72),
    from: sender?.name || sender?.username || '',
    senderId: message.senderId,
    sender,
    timeLabel: formatDateTime(message.createdAt, locale),
    delivered: formatDateTime(message.createdAt, locale),
    priority: message.priority === 'urgent' ? '高优先级' : undefined,
    body: message.body,
    paragraphs: paragraphs.length ? paragraphs : [message.body],
    scope,
    scopeBadge: message.targetType
      ? (SCOPE_LABEL[message.targetType] ?? '全员广播')
      : '全员广播',
  }
}

function isUrgent(mail: Mail) {
  return (
    mail.tag.includes('紧急') ||
    mail.priority === '高优先级' ||
    mail.priority === 'urgent'
  )
}

/** 列表左侧图标：未读为实心未读信，已读为打开的草稿信。 */
function categoryGlyph(mail: Mail): { name: string; box: string } {
  if (mail.unread) {
    return {
      name: 'mark_email_unread',
      box: 'bg-secondary text-on-secondary',
    }
  }
  return {
    name: 'drafts',
    box: 'bg-surface-container-high text-foreground-muted-light',
  }
}

function mailCode(id: string) {
  return id.startsWith('#') ? id : `#${id}`
}

function categoryBadge(
  mail: Mail,
  t: (key: string) => string
): { label: string; highlight: boolean } {
  if (mail.category === 'todo') {
    return { label: t('messages.filterTodo'), highlight: false }
  }
  if (mail.category === 'notice') {
    return { label: t('messages.filterNotice'), highlight: true }
  }
  return { label: t('messages.catSystem'), highlight: false }
}

/** 次级标签：仅补充紧急/安全/发布等，避免与类别标签重复 */
function contentTag(
  mail: Mail,
  t: (key: string) => string
): { label: string; className: string } | null {
  if (isUrgent(mail)) {
    return {
      label: t('messages.tagUrgent'),
      className: 'bg-status-destructive-bg-light text-status-destructive',
    }
  }
  if (
    mail.title.includes('安全') ||
    mail.title.includes('告警') ||
    mail.tag.includes('告警')
  ) {
    return {
      label: t('messages.tagSecurity'),
      className: 'bg-status-warning-bg-light text-status-warning',
    }
  }
  if (
    mail.title.includes('发布') ||
    mail.title.includes('RELEASE') ||
    mail.title.includes('版本') ||
    mail.tag.includes('发布')
  ) {
    return {
      label: t('messages.tagRelease'),
      className: 'bg-status-info-bg-light text-status-info',
    }
  }
  return null
}

function senderIdentity(
  mail: Mail,
  t: (key: string) => string
): UserIdentityData {
  if (mail.sender) {
    const hasName = Boolean(
      mail.sender.name?.trim() ||
      mail.sender.username?.trim() ||
      mail.sender.code?.trim()
    )
    if (hasName) return mail.sender
  }
  if (mail.from.trim()) {
    return { name: mail.from }
  }
  if (mail.senderId) {
    return { name: t('messages.senderUnknown') }
  }
  return { name: t('messages.catSystem') }
}

export function InboxPage() {
  const { t, i18n } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<Filter>('all')
  const [keyword, setKeyword] = useState('')
  const deferredKeyword = useDeferredValue(keyword.trim())
  const [activeId, setActiveId] = useState<string>()
  const [removingId, setRemovingId] = useState<string>()
  const [demoItems, setDemoItems] = useState<DemoInbox[]>(DEMO_INBOX)
  const [page, setPage] = useState(1)
  const [pageKey, setPageKey] = useState('')

  const listFilters = filterToQuery(filter)
  const query = useQuery({
    queryKey: [
      'inbox',
      page,
      filter,
      deferredKeyword,
      listFilters.readStatus ?? '',
      listFilters.category ?? '',
    ],
    queryFn: () =>
      inboxApi.page({
        current: page,
        size: PAGE_SIZE,
        keyword: deferredKeyword || undefined,
        ...listFilters,
      }),
    retry: false,
  })

  const statsQuery = useQuery({
    queryKey: ['inbox-stats'],
    queryFn: inboxApi.inboxStats,
    retry: false,
  })

  const useDemo = Boolean(query.isError)
  const remoteMails = (query.data?.records ?? []).map((item) =>
    fromApi(item, i18n.language)
  )
  const demoMails = demoItems.map(fromDemo)
  const mails = useDemo ? demoMails : remoteMails

  const counts = {
    all: useDemo ? demoMails.length : Number(statsQuery.data?.total) || 0,
    unread: useDemo
      ? demoMails.filter((item) => item.unread).length
      : Number(statsQuery.data?.unread) || 0,
    notice: useDemo
      ? demoMails.filter((item) => item.category === 'notice').length
      : Number(statsQuery.data?.notice) || 0,
    todo: useDemo
      ? demoMails.filter((item) => item.category === 'todo').length
      : Number(statsQuery.data?.todo) || 0,
  }

  const queryText = deferredKeyword.toLowerCase()
  const demoFiltered = demoMails.filter((item) => {
    if (filter === 'unread' && !item.unread) return false
    if (filter === 'notice' && item.category !== 'notice') return false
    if (filter === 'todo' && item.category !== 'todo') return false
    if (!queryText) return true
    const sender = senderIdentity(item, t)
    const hay =
      `${item.title} ${item.snippet} ${item.body} ${item.from} ${sender.name ?? ''} ${sender.username ?? ''}`.toLowerCase()
    return hay.includes(queryText)
  })

  const nextKey = `${filter}\0${deferredKeyword}\0${useDemo ? 'demo' : 'api'}`
  if (pageKey !== nextKey) {
    setPageKey(nextKey)
    setPage(1)
  }

  const total = useDemo
    ? demoFiltered.length
    : Number(query.data?.total) || 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageItems = useDemo
    ? demoFiltered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
    : mails
  const active = pageItems.find((item) => item.id === activeId) ?? pageItems[0]

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['inbox'] })
    void queryClient.invalidateQueries({ queryKey: ['inbox-stats'] })
  }
  const mark = useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) =>
      inboxApi.setRead(id, read),
    onSuccess: () => void invalidate(),
    onError: () => toast.error(t('common.error')),
  })
  const markAll = useMutation({
    mutationFn: inboxApi.markAllRead,
    onSuccess: () => {
      toast.success(t('messages.demoReadAll'))
      void invalidate()
    },
    onError: () => toast.error(t('common.error')),
  })
  const remove = useMutation({
    mutationFn: (ids: string[]) => inboxApi.remove(ids),
    onSuccess: () => {
      setRemovingId(undefined)
      void invalidate()
    },
    onError: () => toast.error(t('common.error')),
  })

  function patchDemo(id: string, unread: boolean) {
    setDemoItems((items) =>
      items.map((item) => (item.id === id ? { ...item, unread } : item))
    )
  }

  function openMail(mail: Mail) {
    setActiveId(mail.id)
    if (!mail.unread) return
    if (useDemo) {
      patchDemo(mail.id, false)
      return
    }
    mark.mutate({ id: mail.id, read: true })
  }

  function step(delta: number) {
    if (pageItems.length === 0) return
    const index = Math.max(
      0,
      pageItems.findIndex((item) => item.id === active?.id)
    )
    const next = pageItems[(index + delta + pageItems.length) % pageItems.length]
    if (!next) return
    openMail(next)
  }

  function markAllRead() {
    if (useDemo) {
      setDemoItems((items) => items.map((item) => ({ ...item, unread: false })))
      toast.success(t('messages.demoReadAll'))
      return
    }
    markAll.mutate()
  }

  function toggleRead(mail: Mail) {
    if (useDemo) {
      patchDemo(mail.id, !mail.unread)
      return
    }
    mark.mutate({ id: mail.id, read: mail.unread })
  }

  if (authPending) return <PageStatus loading />
  if (!canOpen('/messages/inbox')) return <Forbidden />

  return (
    <div className='w-full space-y-space-md'>
      <SurfaceCard className='p-space-lg shadow-sm'>
        <div className='flex flex-col justify-between gap-space-md lg:flex-row lg:items-center'>
          <div className='space-y-1'>
            <div className='flex flex-wrap items-center gap-space-sm'>
              <span className='inline-flex h-8 w-8 items-center justify-center rounded-lg bg-secondary-fixed text-on-secondary-fixed'>
                <MaterialIcon name='notifications_active' size={20} />
              </span>
              <h1 className='font-headline-lg tracking-tight text-on-surface'>
                {t('messages.centerTitle')}
              </h1>
              <span className='rounded bg-surface-subtle-light px-2 py-0.5 font-code-sm font-medium tracking-wider text-foreground-muted-light uppercase'>
                {t('messages.badge')}
              </span>
            </div>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('messages.subtitle')}
            </p>
            {useDemo ? (
              <p className='flex flex-wrap items-center gap-2 font-label-sm text-foreground-muted-light'>
                <span>{t('messages.loadFailed')}</span>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => void query.refetch()}
                >
                  {t('common.retry')}
                </Button>
              </p>
            ) : null}
          </div>
          <div className='flex flex-wrap items-center gap-space-sm'>
            <RefreshButton
              spinning={query.isFetching || statsQuery.isFetching}
              label={t('common.refresh')}
              onClick={() => {
                void query.refetch()
                void statsQuery.refetch()
              }}
            />
            <Button
              variant='secondary'
              className='h-9 shadow-sm'
              disabled={!useDemo && markAll.isPending}
              isLoading={!useDemo && markAll.isPending}
              onClick={markAllRead}
            >
              <MaterialIcon name='done_all' size={18} />
              {t('messages.markAll')}
            </Button>
            <Link
              to='/messages/sent'
              className='inline-flex items-center gap-1.5 rounded-lg bg-surface-subtle-light px-3.5 py-2 font-body-sm text-on-surface transition-colors hover:bg-surface-container-high'
            >
              <MaterialIcon name='outbox' size={18} />
              {t('messages.sentManage')}
            </Link>
            <Link
              to='/messages/compose'
              className='inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 font-body-md-medium text-on-primary shadow-sm transition-all hover:opacity-90 active:scale-[0.99]'
            >
              <MaterialIcon name='send' size={18} />+ {t('messages.composeCta')}
            </Link>
          </div>
        </div>
      </SurfaceCard>

      <div className='grid grid-cols-1 items-start gap-space-md lg:grid-cols-12'>
        <SurfaceCard className='flex h-160 flex-col overflow-hidden shadow-sm lg:col-span-4 lg:h-185'>
          <div className='bg-surface-container-low/50 p-space-sm'>
            <div className='grid grid-cols-4 gap-1 rounded-lg bg-surface-subtle-light p-1 text-center'>
              {FILTERS.map((item) => {
                const count = counts[item.id]
                const activeTab = filter === item.id
                return (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => {
                      setFilter(item.id)
                      setPage(1)
                    }}
                    className={cn(
                      'rounded-md px-2 py-1.5 font-label-sm transition-all',
                      activeTab
                        ? 'bg-surface-container-lowest font-medium text-on-surface shadow-xs'
                        : 'text-foreground-muted-light hover:text-on-surface'
                    )}
                  >
                    {t(item.label)}{' '}
                    <span
                      className={cn(
                        'opacity-70',
                        item.id === 'unread' &&
                          count > 0 &&
                          'font-bold text-status-destructive opacity-100'
                      )}
                    >
                      ({count})
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          <div className='bg-surface-container-lowest p-space-sm'>
            <div className='relative flex items-center'>
              <MaterialIcon
                name='search'
                size={18}
                className='pointer-events-none absolute left-3 text-foreground-muted-light'
              />
              <input
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder={t('messages.searchPlaceholder')}
                className='w-full rounded-lg bg-surface-subtle-light py-2 pr-8 pl-9 font-body-sm text-on-surface outline-none placeholder:text-foreground-muted-light focus:ring-2 focus:ring-secondary/30'
              />
              {keyword ? (
                <button
                  type='button'
                  onClick={() => setKeyword('')}
                  className='absolute right-2.5 text-foreground-muted-light hover:text-on-surface'
                  aria-label={t('common.close')}
                >
                  <MaterialIcon name='cancel' size={16} />
                </button>
              ) : null}
            </div>
          </div>
          <div className='min-h-0 flex-1 overflow-y-auto p-space-sm'>
            {query.isPending ? (
              <p className='px-2 py-10 text-center font-body-sm text-foreground-muted-light'>
                {t('common.loading')}
              </p>
            ) : pageItems.length === 0 ? (
              <EmptyPanel
                dense
                icon='inbox'
                title={t('messages.empty')}
                description={
                  keyword ? t('common.noResult') : t('messages.emptyDetail')
                }
              />
            ) : (
              <div className='flex flex-col gap-3'>
                {pageItems.map((item) => {
                  const selected = item.id === active?.id
                  const category = categoryBadge(item, t)
                  const urgent = isUrgent(item)
                  const glyph = categoryGlyph(item)
                  const sender = senderIdentity(item, t)
                  const senderName = userDisplayName(sender)
                  const initial = senderName.trim().slice(0, 1) || '系'
                  const broadcast = item.scopeBadge === '全员广播'
                  return (
                    <button
                      key={item.id}
                      type='button'
                      onClick={() => openMail(item)}
                      className={cn(
                        'group flex w-full cursor-pointer gap-3 rounded-xl p-4 text-left transition-all',
                        selected
                          ? 'border-2 border-secondary bg-secondary/5 shadow-sm ring-4 ring-secondary/10'
                          : 'border border-border-light/80 bg-surface-container-lowest shadow-xs hover:border-secondary/40 hover:bg-surface-subtle-light'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                          glyph.box
                        )}
                      >
                        <MaterialIcon name={glyph.name} size={20} />
                      </span>
                      <span className='min-w-0 flex-1'>
                        <span className='mb-2 flex items-center justify-between gap-2'>
                          <span className='flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden'>
                            <span
                              className={cn(
                                'shrink-0 font-code-sm text-xs font-semibold',
                                selected
                                  ? 'text-secondary'
                                  : 'text-foreground-muted-light'
                              )}
                            >
                              {mailCode(item.id)}
                            </span>
                            <span className='inline-flex shrink-0 items-center rounded-full border border-secondary/15 bg-secondary-fixed px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-on-secondary-fixed'>
                              {category.label}
                            </span>
                            <span
                              className={cn(
                                'inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap',
                                urgent
                                  ? 'border-status-destructive/20 bg-status-destructive-bg-light text-status-destructive'
                                  : 'border-border-light/70 bg-surface-container-low text-on-surface-variant'
                              )}
                            >
                              {urgent
                                ? t('messages.tagUrgent')
                                : t('messages.priorityNormal')}
                            </span>
                            {item.unread ? (
                              <span
                                className='h-2 w-2 shrink-0 rounded-full bg-secondary'
                                title={t('messages.unread')}
                              />
                            ) : null}
                          </span>
                          <span className='flex shrink-0 items-center gap-1 font-mono text-[11px] whitespace-nowrap text-foreground-muted-light'>
                            <MaterialIcon
                              name='schedule'
                              size={13}
                              className={
                                isUrgent(item)
                                  ? 'text-status-destructive'
                                  : undefined
                              }
                            />
                            {item.timeLabel}
                          </span>
                        </span>
                        <h2 className='line-clamp-1 font-body-md-medium leading-snug text-on-surface transition-colors group-hover:text-secondary'>
                          {item.title}
                        </h2>
                        <span className='mt-2.5 flex items-center justify-between gap-2 border-t border-border-light/60 pt-2.5'>
                          <span className='inline-flex min-w-0 items-center gap-2'>
                            <span className='flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-[10px] font-bold text-on-surface'>
                              {initial}
                            </span>
                            <span className='truncate text-xs font-medium text-on-surface-variant'>
                              {senderName}
                            </span>
                          </span>
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center rounded px-2 py-0.5 text-[11px] font-medium',
                              broadcast
                                ? 'bg-secondary-fixed text-on-secondary-fixed'
                                : 'border border-border-light/60 bg-surface-container-low text-on-surface-variant'
                            )}
                          >
                            {item.scopeBadge}
                          </span>
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <AppPagination
            page={safePage}
            pageSize={PAGE_SIZE}
            total={query.isPending ? 0 : total}
            onPageChange={setPage}
            className='border-0 bg-surface-container-low/40'
          />
        </SurfaceCard>

        <SurfaceCard className='flex h-160 flex-col overflow-hidden p-space-lg shadow-sm lg:col-span-8 lg:h-185'>
          {query.isPending ? (
            <EmptyPanel
              className='flex-1'
              icon='mail'
              title={t('common.loading')}
            />
          ) : !active ? (
            <EmptyPanel
              className='flex-1'
              icon='drafts'
              title={t('messages.detail')}
              description={t('messages.emptyDetail')}
            />
          ) : (
            <article className='flex min-h-0 flex-1 flex-col'>
              <div className='flex items-center justify-between pb-space-md'>
                <div className='flex flex-wrap items-center gap-2'>
                  {(() => {
                    const badge = categoryBadge(active, t)
                    const extra = contentTag(active, t)
                    return (
                      <>
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 font-label-sm font-medium',
                            badge.highlight
                              ? 'bg-secondary text-on-secondary'
                              : 'bg-surface-container-high text-on-surface-variant'
                          )}
                        >
                          {badge.label}
                        </span>
                        {extra ? (
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full px-2 py-0.5 font-label-sm font-medium',
                              extra.className
                            )}
                          >
                            {extra.label}
                          </span>
                        ) : null}
                      </>
                    )
                  })()}
                  <span className='inline-flex items-center rounded-full bg-surface-subtle-light px-2 py-0.5 font-label-sm font-medium text-foreground-muted-light'>
                    {t('messages.inboxBox')}
                  </span>
                </div>
                <div className='flex items-center gap-1'>
                  <IconButton
                    label={t('messages.prev')}
                    icon='arrow_upward'
                    onClick={() => step(-1)}
                  />
                  <IconButton
                    label={t('messages.next')}
                    icon='arrow_downward'
                    onClick={() => step(1)}
                  />
                  <span className='mx-1 h-4 w-px bg-surface-container-high' />
                  <IconButton
                    label={
                      active.unread
                        ? t('messages.read')
                        : t('messages.markUnread')
                    }
                    icon='mark_email_unread'
                    onClick={() => toggleRead(active)}
                  />
                  <button
                    type='button'
                    title={t('common.delete')}
                    onClick={() => setRemovingId(active.id)}
                    className='rounded-lg p-1.5 text-foreground-muted-light hover:bg-status-destructive-bg-light hover:text-status-destructive'
                  >
                    <MaterialIcon name='delete' size={20} />
                  </button>
                </div>
              </div>
              <h2 className='py-space-sm font-headline-lg leading-tight text-on-surface'>
                {active.title}
              </h2>
              <div className='my-space-sm grid grid-cols-1 gap-3 rounded-lg bg-surface-container-low/60 p-space-md font-body-sm md:grid-cols-2'>
                <div className='space-y-1.5'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='shrink-0 font-label-sm text-foreground-muted-light'>
                      {t('messages.senderUnit')}：
                    </span>
                    <UserIdentity
                      size='sm'
                      user={senderIdentity(active, t)}
                      showDepartment
                      showPosition
                      className='min-w-0'
                    />
                  </div>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.deliveredAt')}：
                    </span>
                    <span className='font-code-sm text-on-surface'>
                      {active.delivered}
                    </span>
                  </div>
                </div>
                <div className='space-y-1.5'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.receiveScope')}：
                    </span>
                    <span className='inline-flex items-center gap-1 rounded bg-surface-container-high/80 px-2 py-0.5 font-label-sm text-on-surface'>
                      <MaterialIcon name='groups' size={14} />
                      {active.scope}
                    </span>
                  </div>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.readStatus')}：
                    </span>
                    {active.unread ? (
                      <span className='inline-flex items-center gap-1 font-label-sm text-secondary'>
                        <span className='h-1.5 w-1.5 rounded-full bg-secondary' />
                        {t('messages.stillUnread')}
                      </span>
                    ) : (
                      <span className='inline-flex items-center gap-1 font-label-sm text-status-success'>
                        <MaterialIcon name='check_circle' size={14} />
                        {t('messages.markedRead')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className='my-space-sm min-h-0 flex-1 space-y-space-md overflow-y-auto pr-1 font-body-md leading-relaxed text-on-surface'>
                <MailBody mail={active} />
                {active.attachment ? (
                  <div className='flex items-center justify-between gap-3 rounded-lg bg-surface-container-low p-space-sm'>
                    <div className='flex min-w-0 items-center gap-3'>
                      <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-status-destructive'>
                        <MaterialIcon name='picture_as_pdf' size={24} />
                      </span>
                      <span className='min-w-0'>
                        <span className='block truncate font-body-md-medium text-on-surface'>
                          {active.attachment.name}
                        </span>
                        <span className='block font-label-sm text-foreground-muted-light'>
                          {active.attachment.meta}
                        </span>
                      </span>
                    </div>
                    <button
                      type='button'
                      onClick={() => toast(t('common.unsupported'))}
                      className='inline-flex shrink-0 items-center gap-1 rounded-md bg-surface-container-lowest px-3 py-1.5 font-label-md text-secondary hover:bg-surface-container-high'
                    >
                      <MaterialIcon name='download' size={16} />
                      {t('messages.downloadAppendix')}
                    </button>
                  </div>
                ) : null}
              </div>
              <div className='flex flex-col justify-between gap-3 bg-surface-container-lowest pt-space-md sm:flex-row sm:items-center'>
                <div className='flex flex-wrap items-center gap-2'>
                  <Link
                    to='/overview'
                    className='inline-flex items-center gap-1 rounded-lg bg-secondary/10 px-3 py-1.5 font-body-sm text-secondary hover:bg-secondary/15'
                  >
                    <MaterialIcon name='speed' size={16} />
                    {t('messages.gotoOverview')}
                  </Link>
                  <button
                    type='button'
                    onClick={() => toast(t('common.previewOnly'))}
                    className='inline-flex items-center gap-1 rounded-lg bg-surface-subtle-light px-3 py-1.5 font-body-sm text-on-surface hover:bg-surface-container-low'
                  >
                    <MaterialIcon name='history' size={16} />
                    {t('messages.viewChangelog')}
                  </button>
                </div>
                <p className='font-label-sm text-[12px] text-foreground-muted-light italic'>
                  {t('messages.noReply')}
                </p>
              </div>
            </article>
          )}
        </SurfaceCard>
      </div>

      <ConfirmDialog
        open={Boolean(removingId)}
        title={t('common.delete')}
        description={
          pageItems.find((item) => item.id === removingId)?.title ??
          mails.find((item) => item.id === removingId)?.title
        }
        destructive
        pending={remove.isPending}
        onClose={() => setRemovingId(undefined)}
        onConfirm={() => {
          if (!removingId) return
          if (useDemo) {
            setDemoItems((items) =>
              items.filter((item) => item.id !== removingId)
            )
            setRemovingId(undefined)
            if (activeId === removingId) setActiveId(undefined)
            toast.success(t('messages.demoRemoved'))
            return
          }
          remove.mutate([removingId])
        }}
      />
    </div>
  )
}

function MailBody({ mail }: { mail: Mail }) {
  return <MarkdownBody content={mail.body} />
}

function IconButton({
  label,
  icon,
  onClick,
}: {
  label: string
  icon: string
  onClick: () => void
}) {
  return (
    <button
      type='button'
      title={label}
      aria-label={label}
      onClick={onClick}
      className='rounded-lg p-1.5 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
    >
      <MaterialIcon name={icon} size={20} />
    </button>
  )
}
