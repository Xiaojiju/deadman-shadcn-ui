import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { inboxApi, type InboxMessage } from '@/api/notifications'
import { DEMO_INBOX, type DemoInbox } from '@/lib/demo-seed'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/business/confirm-dialog'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MarkdownBody } from '@/components/business/markdown-body'
import { MaterialIcon } from '@/components/business/material-icon'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { SurfaceCard } from '@/components/business/surface-card'
import {
  UserIdentity,
  type UserIdentityData,
} from '@/components/business/user-identity'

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
  scope: string
  senderTag: string
  attachment?: { name: string; meta: string }
}

const PAGE_SIZE = 6

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'messages.filterAll' },
  { id: 'unread', label: 'messages.filterUnread' },
  { id: 'notice', label: 'messages.filterNotice' },
  { id: 'todo', label: 'messages.filterTodo' },
]

const SCOPE_LABEL: Record<number, string> = {
  1: '指定用户',
  2: '指定部门',
  3: '指定职位',
  4: '全员广播通知',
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
      ? '全员广播通知（共投递 1,280 人）'
      : item.category === 'todo'
        ? '待办处理人'
        : item.category === 'notice'
          ? '公告订阅范围'
          : '收件箱',
    senderTag: item.from.slice(0, 2),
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
    senderTag: (sender?.name || '系').slice(0, 2),
  }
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
  if (
    mail.tag.includes('紧急') ||
    mail.priority === '高优先级' ||
    mail.priority === 'urgent'
  ) {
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
      className: 'bg-status-destructive-bg-light text-status-destructive',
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

function listIcon(mail: Mail) {
  if (mail.category === 'todo') return 'checklist'
  if (
    mail.tag.includes('紧急') ||
    mail.priority === '高优先级' ||
    mail.priority === 'urgent'
  ) {
    return 'warning'
  }
  if (mail.category === 'notice') return 'campaign'
  return 'mail'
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
  const [activeId, setActiveId] = useState<string>()
  const [removingId, setRemovingId] = useState<string>()
  const [demoItems, setDemoItems] = useState<DemoInbox[]>(DEMO_INBOX)
  const [page, setPage] = useState(1)
  const [pageKey, setPageKey] = useState('')

  const query = useQuery({
    queryKey: ['inbox'],
    queryFn: () => inboxApi.list(),
    retry: false,
  })

  const remote = query.data
  const useDemo = !query.isPending && (remote?.length ?? 0) === 0
  const mails = useDemo
    ? demoItems.map(fromDemo)
    : (remote ?? []).map((item) => fromApi(item, i18n.language))

  const counts = {
    all: mails.length,
    unread: mails.filter((item) => item.unread).length,
    notice: mails.filter((item) => item.category === 'notice').length,
    todo: mails.filter((item) => item.category === 'todo').length,
  }

  const queryText = keyword.trim().toLowerCase()
  const filtered = mails.filter((item) => {
    if (filter === 'unread' && !item.unread) return false
    if (filter === 'notice' && item.category !== 'notice') return false
    if (filter === 'todo' && item.category !== 'todo') return false
    if (!queryText) return true
    const sender = senderIdentity(item, t)
    const hay =
      `${item.title} ${item.snippet} ${item.body} ${item.from} ${sender.name ?? ''} ${sender.username ?? ''}`.toLowerCase()
    return hay.includes(queryText)
  })

  const nextKey = `${filter}\0${keyword}\0${useDemo ? 'demo' : 'api'}`
  if (pageKey !== nextKey) {
    setPageKey(nextKey)
    setPage(1)
  }

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  )
  const active = filtered.find((item) => item.id === activeId) ?? pageItems[0]

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['inbox'] })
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
    if (filtered.length === 0) return
    const index = Math.max(
      0,
      filtered.findIndex((item) => item.id === active?.id)
    )
    const next = filtered[(index + delta + filtered.length) % filtered.length]
    if (!next) return
    openMail(next)
    setPage(Math.floor(filtered.indexOf(next) / PAGE_SIZE) + 1)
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
    <div className='space-y-space-md'>
      <SurfaceCard className='p-space-lg'>
        <div className='flex flex-col justify-between gap-space-md lg:flex-row lg:items-center'>
          <div className='space-y-1'>
            <div className='flex flex-wrap items-center gap-space-sm'>
              <span className='inline-flex h-8 w-8 items-center justify-center rounded-lg bg-secondary-fixed text-on-secondary-fixed'>
                <MaterialIcon name='notifications_active' size={20} />
              </span>
              <h1 className='font-headline-lg tracking-tight text-on-surface'>
                {t('messages.centerTitle')}
              </h1>
              <Badge className='font-code-sm tracking-wider uppercase'>
                {t('messages.badge')}
              </Badge>
            </div>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('messages.subtitle')}
            </p>
            {useDemo && query.isError ? (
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
            <Button
              variant='secondary'
              isLoading={!useDemo && markAll.isPending}
              onClick={markAllRead}
            >
              <MaterialIcon name='done_all' size={18} />
              {t('messages.markAll')}
            </Button>
            <Link
              to='/messages/drafts'
              className='inline-flex h-9 items-center gap-1.5 rounded-lg bg-surface-subtle-light px-3.5 font-body-sm text-on-surface hover:bg-surface-container-low'
            >
              <MaterialIcon name='draft' size={18} />
              {t('messages.openDrafts')}
            </Link>
            <Link
              to='/messages/sent'
              className='inline-flex h-9 items-center gap-1.5 rounded-lg bg-surface-subtle-light px-3.5 font-body-sm text-on-surface hover:bg-surface-container-low'
            >
              <MaterialIcon name='outbox' size={18} />
              {t('messages.sentManage')}
            </Link>
            <Link
              to='/messages/compose'
              className='inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 font-body-md-medium text-primary-foreground shadow-sm hover:opacity-90'
            >
              <MaterialIcon name='send' size={18} />+ {t('messages.composeCta')}
            </Link>
          </div>
        </div>
      </SurfaceCard>

      <div className='grid grid-cols-1 items-start gap-space-md lg:grid-cols-12'>
        <SurfaceCard className='flex h-[640px] flex-col gap-space-sm overflow-hidden lg:col-span-4 lg:h-[740px]'>
          <div className='space-y-space-sm bg-surface-container-low/50 p-space-sm'>
            <div className='grid grid-cols-4 gap-1 rounded-lg bg-surface-subtle-light p-1 text-center'>
              {FILTERS.map((item) => {
                const count = counts[item.id]
                const activeTab = filter === item.id
                return (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => setFilter(item.id)}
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
                className='h-9 w-full rounded-lg border border-border-light/60 bg-surface-container-lowest py-2 pr-8 pl-9 font-body-sm text-on-surface outline-none placeholder:text-foreground-muted-light focus:ring-2 focus:ring-secondary/30'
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
          <div className='min-h-0 flex-1 space-y-2 overflow-y-auto bg-surface-container-lowest p-space-sm'>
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
              pageItems.map((item) => {
                const selected = item.id === active?.id
                const badge = categoryBadge(item, t)
                const extra = contentTag(item, t)
                const icon = listIcon(item)
                const sender = senderIdentity(item, t)
                return (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => openMail(item)}
                    className={cn(
                      'group flex w-full items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors',
                      selected
                        ? 'bg-secondary-fixed/50'
                        : 'hover:bg-surface-container-low'
                    )}
                  >
                    <span className='flex min-w-0 items-start gap-2'>
                      <span
                        className={cn(
                          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                          selected
                            ? 'bg-secondary text-on-primary'
                            : 'bg-surface-container-low text-on-surface'
                        )}
                      >
                        <MaterialIcon name={icon} size={18} />
                      </span>
                      <span className='min-w-0 space-y-1'>
                        <span className='flex flex-wrap items-center gap-1.5'>
                          <span
                            className={cn(
                              'rounded px-2 py-0.5 font-label-sm font-medium',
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
                                'rounded px-2 py-0.5 font-label-sm font-medium',
                                extra.className
                              )}
                            >
                              {extra.label}
                            </span>
                          ) : null}
                          {item.unread ? (
                            <span className='rounded bg-status-destructive-bg-light px-2 py-0.5 font-label-sm font-medium text-status-destructive'>
                              {t('messages.unread')}
                            </span>
                          ) : (
                            <span className='rounded bg-surface-subtle-light px-2 py-0.5 font-label-sm font-medium text-foreground-muted-light'>
                              {t('messages.read')}
                            </span>
                          )}
                          <span className='font-code-sm text-muted-foreground'>
                            {item.timeLabel}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'block line-clamp-1 font-body-md-medium text-on-surface',
                            selected && 'font-semibold',
                            item.unread && !selected && 'font-semibold'
                          )}
                        >
                          {item.title}
                        </span>
                        <span className='block line-clamp-2 font-body-sm text-muted-foreground'>
                          {item.snippet}
                        </span>
                        <span className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-0.5'>
                          <UserIdentity
                            size='sm'
                            user={sender}
                            showDepartment={false}
                            showPosition={false}
                            className='min-w-0'
                            nameClassName='font-label-sm font-medium'
                          />
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center gap-1 font-label-sm text-secondary',
                              selected
                                ? 'font-semibold'
                                : 'opacity-0 group-hover:opacity-100'
                            )}
                          >
                            {t('messages.viewDetail')}
                            <MaterialIcon name='arrow_forward' size={14} />
                          </span>
                        </span>
                      </span>
                    </span>
                  </button>
                )
              })
            )}
          </div>
          <div className='flex items-center justify-between bg-surface-container-low/40 p-3 font-label-sm text-foreground-muted-light'>
            <span>
              {t('messages.showing', {
                count: query.isPending ? 0 : filtered.length,
              })}
            </span>
            <span className='flex items-center gap-1'>
              <button
                type='button'
                disabled={safePage <= 1}
                onClick={() => setPage(safePage - 1)}
                className='rounded p-1 hover:bg-surface-container-high disabled:opacity-40'
                aria-label={t('messages.prev')}
              >
                <MaterialIcon name='chevron_left' size={16} />
              </button>
              <span className='px-2 font-code-sm'>
                {safePage} / {pageCount}
              </span>
              <button
                type='button'
                disabled={safePage >= pageCount}
                onClick={() => setPage(safePage + 1)}
                className='rounded p-1 hover:bg-surface-container-high disabled:opacity-40'
                aria-label={t('messages.next')}
              >
                <MaterialIcon name='chevron_right' size={16} />
              </button>
            </span>
          </div>
        </SurfaceCard>

        <SurfaceCard className='flex h-[640px] flex-col overflow-hidden p-space-lg lg:col-span-8 lg:h-[740px]'>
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
        description={mails.find((item) => item.id === removingId)?.title}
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
