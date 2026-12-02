import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { inboxApi, type InboxMessage } from '@/api/notifications'
import { withSeed } from '@/lib/seeded-list'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MarkdownBody } from '@/components/business/markdown-body'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { StatCard } from '@/components/business/stat-card'
import { SurfaceCard } from '@/components/business/surface-card'

const PAGE_SIZE = 4

const SEED_SENT: InboxMessage[] = [
  {
    id: 'sent-demo-1',
    title: '【维护通知】生产环境核心数据库平滑升级预告',
    body: '为全面提升业务并发处理能力与存储吞吐，平台计划于 2026年10月24日 02:00-04:00 执行集群架构升级，期间将有秒级读写闪断。\n\n影响范围与注意事项：\n1. 连接抖动：登录与写操作可能出现 10–30 秒断连。\n2. 只读保障：报表浏览、权限查阅、字典缓存由只读从节点托管。\n3. 应急专线：NOC 值班分机保持畅通。',
    unread: false,
    createdAt: '2026-11-26T10:15:24+08:00',
    category: 'notice',
    priority: 'urgent',
    targetType: 4,
    recipientCount: 1280,
    readCount: 892,
    readWithin24hCount: 780,
    deliveryRate: 1,
    readRate: 0.697,
    readRate24h: 0.609,
    senderId: '运维安全团队',
  },
  {
    id: 'sent-demo-2',
    title: '【安全告警】安全策略合规周报与非法登录拦截通报',
    body: '上周拦截高危异地暴力撞库 1,429 次，涉及研发测试环境与主控节点。请各部门核对本周账号异动与 API 密钥轮转情况。',
    unread: false,
    createdAt: '2026-11-25T09:30:00+08:00',
    category: 'notice',
    priority: 'urgent',
    targetType: 3,
    recipientCount: 42,
    readCount: 42,
    readWithin24hCount: 40,
    deliveryRate: 1,
    readRate: 1,
    readRate24h: 0.952,
    senderId: '安全网关',
  },
  {
    id: 'sent-demo-3',
    title: '【审批流】新入职管理员账号组织绑定与权限预设就绪',
    body: '三位初级运维工程师已通过 LDAP 验证，请确认其生产只读权限配置与部门归属是否正确。',
    unread: false,
    createdAt: '2026-11-21T16:20:00+08:00',
    category: 'todo',
    priority: 'normal',
    targetType: 1,
    recipientCount: 3,
    readCount: 3,
    readWithin24hCount: 3,
    deliveryRate: 1,
    readRate: 1,
    readRate24h: 1,
    senderId: '系统工作流',
  },
  {
    id: 'sent-demo-4',
    title: '【基座发布】通用后台管理基座 V1.1.0-RELEASE 正式部署通知',
    body: '新增多因子认证插件与全站深色主题切换功能，已完成全量回滚测试。请各业务线按契约接入外观主题配置。',
    unread: false,
    createdAt: '2026-11-18T11:00:00+08:00',
    category: 'notice',
    priority: 'normal',
    targetType: 4,
    recipientCount: 1280,
    readCount: 1240,
    readWithin24hCount: 1100,
    deliveryRate: 1,
    readRate: 0.968,
    readRate24h: 0.859,
    senderId: '产品研发部',
  },
  {
    id: 'sent-demo-5',
    title: '角色权限矩阵变更已生效',
    body: 'DEV_LEAD 角色已追加「流程模型发布」能力点，相关成员下次登录后生效。如需回滚请联系安全管理员。',
    unread: false,
    createdAt: '2026-11-12T18:05:00+08:00',
    category: 'todo',
    priority: 'normal',
    targetType: 2,
    recipientCount: 18,
    readCount: 16,
    readWithin24hCount: 11,
    deliveryRate: 1,
    readRate: 0.889,
    readRate24h: 0.611,
    senderId: '安全审计',
  },
  {
    id: 'sent-demo-6',
    title: '流程中心 v1.1-RELEASE 发布说明',
    body: '新增流程引擎套件与全局 Agent 抽屉规范，请各业务线按契约接入。详情见流程中心 / 流程模型编排。',
    unread: false,
    createdAt: '2026-11-05T11:30:00+08:00',
    category: 'notice',
    priority: 'normal',
    targetType: 4,
    recipientCount: 64,
    readCount: 40,
    readWithin24hCount: 22,
    deliveryRate: 0.969,
    readRate: 0.625,
    readRate24h: 0.344,
    senderId: '架构委员会',
  },
]

type ScopeFilter = 'all' | 'broadcast' | 'dept' | 'position' | 'user'
type TypeFilter = 'all' | 'notice' | 'security' | 'release' | 'todo'
type TimeFilter = '7' | '30' | '90'

function meanRate(
  rows: InboxMessage[],
  key: 'deliveryRate' | 'readRate24h'
) {
  const nums = rows
    .map((row) => row[key])
    .filter((value): value is number => typeof value === 'number')
  if (!nums.length) return null
  return nums.reduce((sum, value) => sum + value, 0) / nums.length
}

function formatRate(rate: number | null | undefined, dash: string) {
  if (rate == null || Number.isNaN(Number(rate))) return dash
  return `${(Number(rate) * 100).toFixed(1)}%`
}

function pct(value: number) {
  return `${(value * 100).toFixed(1)}%`
}

function audienceLabel(
  item: InboxMessage,
  t: (key: string, opts?: Record<string, unknown>) => string
) {
  const count = item.recipientCount
  const suffix = count != null ? ` (${count}${t('messages.metricCoverageUnit') || '人'})` : ''
  if (item.targetType === 4)
    return `${t('messages.audienceBroadcast')}${suffix}`
  if (item.targetType === 3)
    return `${t('messages.audiencePosition')}${suffix}`
  if (item.targetType === 2) return `${t('messages.audienceDept')}${suffix}`
  if (item.targetType === 1) return `${t('messages.audienceUser')}${suffix}`
  return `${t('messages.audienceBroadcast')}${suffix}`
}

function categoryTag(
  item: InboxMessage,
  t: (key: string) => string
): { label: string; className: string } {
  const title = item.title
  if (title.includes('安全') || title.includes('告警')) {
    return {
      label: t('messages.tagSecurity'),
      className: 'bg-status-destructive-bg-light text-status-destructive',
    }
  }
  if (title.includes('发布') || title.includes('RELEASE') || title.includes('版本')) {
    return {
      label: t('messages.tagRelease'),
      className: 'bg-status-info-bg-light text-status-info',
    }
  }
  if (item.category === 'todo') {
    return {
      label: t('messages.tagTodo'),
      className: 'bg-surface-subtle-light text-foreground-muted-light',
    }
  }
  return {
    label: t('messages.tagNotice'),
    className: 'bg-status-warning-bg-light text-status-warning',
  }
}

function matchesType(item: InboxMessage, type: TypeFilter) {
  if (type === 'all') return true
  if (type === 'todo') return item.category === 'todo'
  if (type === 'security') {
    return item.title.includes('安全') || item.title.includes('告警')
  }
  if (type === 'release') {
    return (
      item.title.includes('发布') ||
      item.title.includes('RELEASE') ||
      item.title.includes('版本')
    )
  }
  return item.category === 'notice' && !item.title.includes('安全')
}

function matchesScope(item: InboxMessage, scope: ScopeFilter) {
  if (scope === 'all') return true
  if (scope === 'broadcast') return item.targetType === 4 || item.targetType == null
  if (scope === 'dept') return item.targetType === 2
  if (scope === 'position') return item.targetType === 3
  return item.targetType === 1
}

function matchesTime(item: InboxMessage, days: TimeFilter) {
  const created = new Date(item.createdAt).getTime()
  if (Number.isNaN(created)) return true
  const windowMs = Number(days) * 24 * 60 * 60 * 1000
  return Date.now() - created <= windowMs
}

function auditId(item: InboxMessage) {
  const stamp = item.createdAt.replace(/\D/g, '').slice(0, 8) || '00000000'
  const tail = item.id.replace(/\D/g, '').slice(-4).padStart(4, '0')
  return `SEC-NTF-${stamp}-${tail}`
}

export function SentPage() {
  const { t, i18n } = useTranslation()
  const dash = t('common.dash')
  const query = useQuery({
    queryKey: ['sent'],
    queryFn: () => inboxApi.sent(),
    retry: false,
  })
  const stats = useQuery({
    queryKey: ['sent-stats'],
    queryFn: inboxApi.stats,
    retry: false,
  })
  const inbox = useQuery({
    queryKey: ['inbox'],
    queryFn: () => inboxApi.list(),
    retry: false,
  })
  const unreadBadge = inbox.data?.filter((item) => item.unread).length ?? 0

  const [keyword, setKeyword] = useState('')
  const [scope, setScope] = useState<ScopeFilter>('all')
  const [type, setType] = useState<TypeFilter>('all')
  const [time, setTime] = useState<TimeFilter>('30')
  const [activeId, setActiveId] = useState<string>()
  const [page, setPage] = useState(1)

  const sentSeeded = withSeed(query.data, SEED_SENT, {
    error: query.error,
    pending: query.isPending,
  })

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return sentSeeded.items.filter((item) => {
      if (!matchesScope(item, scope)) return false
      if (!matchesType(item, type)) return false
      if (!matchesTime(item, time)) return false
      if (!q) return true
      const hay = `${item.title} ${item.body} ${item.id}`.toLowerCase()
      return hay.includes(q)
    })
  }, [sentSeeded.items, keyword, scope, type, time])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  )
  const active =
    filtered.find((item) => item.id === activeId) ?? pageItems[0] ?? filtered[0]

  const waiting = query.isPending && stats.isPending && !sentSeeded.seeded
  const sentCount = stats.data?.sentCount ?? sentSeeded.items.length
  const coverage =
    stats.data?.coverageCount ??
    sentSeeded.items.reduce((sum, item) => sum + (item.recipientCount ?? 0), 0)
  const averageDeliveryRate =
    stats.data?.averageDeliveryRate ??
    (sentSeeded.seeded ? meanRate(sentSeeded.items, 'deliveryRate') : null)
  const readRate24h =
    stats.data?.readRate24h ??
    (sentSeeded.seeded ? meanRate(sentSeeded.items, 'readRate24h') : null)

  const recipientTotal = active?.recipientCount ?? 0
  const readCount = active?.readCount ?? 0
  const unreadCount = Math.max(0, recipientTotal - readCount)
  const readRatio = recipientTotal > 0 ? readCount / recipientTotal : 0
  const unreadRatio = recipientTotal > 0 ? unreadCount / recipientTotal : 0
  const undelivered =
    active?.deliveryRate != null && active.recipientCount != null
      ? Math.max(
          0,
          Math.round(active.recipientCount * (1 - active.deliveryRate))
        )
      : 0

  function resetFilters() {
    setKeyword('')
    setScope('all')
    setType('all')
    setTime('30')
    setPage(1)
  }

  const selectClass =
    'h-9 rounded-lg border-0 bg-surface-subtle-light px-3 font-body-sm text-on-surface shadow-none transition-colors hover:bg-surface-container-low'

  return (
    <div className='flex flex-col gap-space-lg'>
      <PageHeader
        title={t('messages.sentTitle')}
        badge={
          <Badge className='rounded-full bg-surface-container-high font-code-sm text-on-surface-variant'>
            {t('messages.sentBadge')}
          </Badge>
        }
        description={t('messages.sentSubtitle')}
        actions={
          <>
            <Link
              to='/messages/inbox'
              className='inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-light bg-surface-container-lowest px-3.5 font-body-sm text-on-surface shadow-sm hover:bg-surface-subtle-light'
            >
              <MaterialIcon name='arrow_back' size={18} />
              {t('messages.backUnread')}
              {unreadBadge > 0 ? (
                <span className='rounded-full bg-surface-container-high px-1.5 font-label-sm text-secondary'>
                  {unreadBadge}
                </span>
              ) : null}
            </Link>
            <Link
              to='/messages/compose'
              className='inline-flex h-9 items-center gap-1.5 rounded-lg bg-secondary px-3.5 font-body-sm text-on-secondary shadow-sm hover:bg-secondary/90'
            >
              <MaterialIcon name='add' size={18} />
              {t('messages.composeCta')}
            </Link>
          </>
        }
      />

      <div className='grid gap-space-md md:grid-cols-2 xl:grid-cols-4'>
        <StatCard
          title={t('messages.metricSent')}
          value={waiting ? '—' : (sentCount ?? 0)}
          unit={t('messages.metricSentUnit')}
          glyph='forward_to_inbox'
          meta={t('messages.metricSentMeta')}
        />
        <StatCard
          title={t('messages.metricCoverage')}
          value={waiting ? '—' : (coverage ?? 0)}
          unit={t('messages.metricCoverageUnit')}
          glyph='group'
          meta={t('messages.metricCoverageMeta')}
        />
        <StatCard
          title={t('messages.averageDeliveryRate')}
          value={
            stats.isPending && !sentSeeded.seeded
              ? '—'
              : formatRate(averageDeliveryRate, dash)
          }
          glyph='check_circle'
          meta={t('messages.metricDeliveryMeta')}
        />
        <StatCard
          title={t('messages.readRate24h')}
          value={
            stats.isPending && !sentSeeded.seeded
              ? '—'
              : formatRate(readRate24h, dash)
          }
          glyph='visibility'
          meta={t('messages.metricRead24hMeta')}
        />
      </div>

      <SurfaceCard className='flex flex-col gap-space-sm p-space-sm md:flex-row md:items-center md:justify-between'>
        <div className='relative w-full md:w-80'>
          <MaterialIcon
            name='search'
            size={18}
            className='pointer-events-none absolute top-2.5 left-3 text-foreground-muted-light'
          />
          <input
            value={keyword}
            onChange={(event) => {
              setKeyword(event.target.value)
              setPage(1)
            }}
            placeholder={t('messages.searchSentPlaceholder')}
            className='h-9 w-full rounded-lg bg-surface-subtle-light py-2 pr-8 pl-9 font-body-sm text-on-surface outline-none placeholder:text-foreground-muted-light focus:bg-surface-container-lowest focus:ring-1 focus:ring-secondary'
          />
        </div>
        <div className='flex w-full flex-wrap items-center gap-space-xs md:w-auto'>
          <Select
            value={scope}
            onValueChange={(value) => {
              setScope(value as ScopeFilter)
              setPage(1)
            }}
          >
            <SelectTrigger className={selectClass}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position='popper'>
              <SelectGroup>
                <SelectItem value='all'>
                  {t('messages.scopeFilter')}：{t('messages.scopeAll')}
                </SelectItem>
                <SelectItem value='broadcast'>{t('messages.scopeBroadcast')}</SelectItem>
                <SelectItem value='dept'>{t('messages.scopeDept')}</SelectItem>
                <SelectItem value='position'>{t('messages.scopePosition')}</SelectItem>
                <SelectItem value='user'>{t('messages.scopeUser')}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select
            value={type}
            onValueChange={(value) => {
              setType(value as TypeFilter)
              setPage(1)
            }}
          >
            <SelectTrigger className={selectClass}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position='popper'>
              <SelectGroup>
                <SelectItem value='all'>
                  {t('messages.typeFilter')}：{t('messages.typeAll')}
                </SelectItem>
                <SelectItem value='notice'>{t('messages.typeNotice')}</SelectItem>
                <SelectItem value='security'>{t('messages.typeSecurity')}</SelectItem>
                <SelectItem value='release'>{t('messages.typeRelease')}</SelectItem>
                <SelectItem value='todo'>{t('messages.typeTodo')}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select
            value={time}
            onValueChange={(value) => {
              setTime(value as TimeFilter)
              setPage(1)
            }}
          >
            <SelectTrigger className={selectClass}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position='popper'>
              <SelectGroup>
                <SelectItem value='30'>
                  {t('messages.timeFilter')}：{t('messages.time30')}
                </SelectItem>
                <SelectItem value='7'>{t('messages.time7')}</SelectItem>
                <SelectItem value='90'>{t('messages.time90')}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <button
            type='button'
            title={t('messages.resetFilters')}
            onClick={resetFilters}
            className='rounded-lg p-2 text-foreground-muted-light transition-colors hover:bg-surface-subtle-light hover:text-on-surface'
          >
            <MaterialIcon name='restart_alt' size={18} />
          </button>
        </div>
      </SurfaceCard>

      <div className='grid grid-cols-1 items-start gap-space-lg lg:grid-cols-12'>
        <SurfaceCard className='flex flex-col p-4 lg:col-span-4'>
          <div className='mb-3 flex items-center justify-between gap-2'>
            <div className='flex items-center gap-2'>
              <h2 className='font-headline-sm'>{t('messages.history')}</h2>
              <Badge>
                {t('messages.sentHistoryCount', { count: filtered.length })}
              </Badge>
            </div>
            <span className='inline-flex items-center gap-0.5 font-label-sm text-muted-foreground'>
              <MaterialIcon name='sort' size={14} />
              {t('messages.sortByTime')}
            </span>
          </div>

          <div className='space-y-2'>
            {pageItems.length === 0 ? (
              <EmptyPanel
                dense
                title={t('common.empty')}
                description={t('common.noResult')}
              />
            ) : (
              pageItems.map((item) => {
                const selected = active?.id === item.id
                const tag = categoryTag(item, t)
                const total = item.recipientCount ?? 0
                const read = item.readCount ?? 0
                const rateLabel = formatRate(item.readRate, dash)
                const icon =
                  item.category === 'todo'
                    ? 'checklist'
                    : item.priority === 'urgent'
                      ? 'warning'
                      : item.targetType === 4
                        ? 'campaign'
                        : 'mail'
                return (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => setActiveId(item.id)}
                    className={cn(
                      'flex w-full items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors',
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
                              item.targetType === 4
                                ? 'bg-secondary text-on-secondary'
                                : 'bg-surface-container-high text-on-surface-variant'
                            )}
                          >
                            {audienceLabel(item, t)}
                          </span>
                          <span
                            className={cn(
                              'rounded px-2 py-0.5 font-label-sm font-medium',
                              tag.className
                            )}
                          >
                            {tag.label}
                          </span>
                          <span className='font-code-sm text-muted-foreground'>
                            {formatDateTime(item.createdAt, i18n.language)}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'block line-clamp-1 font-body-md-medium text-on-surface',
                            selected && 'font-semibold'
                          )}
                        >
                          {item.title}
                        </span>
                        <span className='block line-clamp-2 font-body-sm text-muted-foreground'>
                          {item.body.replace(/\s+/g, ' ')}
                        </span>
                        <span className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-0.5 font-label-sm text-foreground-muted-light'>
                          <span
                            className={cn(
                              selected && 'font-semibold text-secondary'
                            )}
                          >
                            {t('messages.readProgress', {
                              read,
                              total: total || dash,
                            })}
                            {item.readRate != null ? ` (${rateLabel})` : ''}
                          </span>
                          <span className='inline-flex items-center gap-1 text-status-success'>
                            <MaterialIcon name='done_all' size={14} />
                            {item.deliveryRate != null
                              ? t('messages.deliveryOk', {
                                  rate: formatRate(item.deliveryRate, dash),
                                })
                              : t('messages.deliverySuccess')}
                          </span>
                        </span>
                      </span>
                    </span>
                  </button>
                )
              })
            )}
          </div>

          <div className='mt-3 flex items-center justify-between border-t border-border-light/60 pt-3 font-label-sm text-muted-foreground'>
            <span>
              {t('messages.sentPager', {
                total: filtered.length,
                page: safePage,
                pages: pageCount,
              })}
            </span>
            <div className='flex items-center gap-1'>
              <button
                type='button'
                disabled={safePage <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                className='rounded p-1 hover:bg-surface-container-low disabled:opacity-40'
              >
                <MaterialIcon name='chevron_left' size={18} />
              </button>
              <button
                type='button'
                disabled={safePage >= pageCount}
                onClick={() =>
                  setPage((value) => Math.min(pageCount, value + 1))
                }
                className='rounded p-1 text-on-surface hover:bg-surface-container-low disabled:opacity-40'
              >
                <MaterialIcon name='chevron_right' size={18} />
              </button>
            </div>
          </div>
        </SurfaceCard>

        <div className='flex flex-col gap-space-md lg:col-span-8'>
          {active ? (
            <>
              <SurfaceCard className='flex flex-col gap-space-md p-space-lg'>
                <div className='flex flex-col justify-between gap-space-sm md:flex-row md:items-start'>
                  <div className='flex flex-col gap-1'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <span className='rounded bg-status-warning-bg-light px-2 py-0.5 font-label-sm font-semibold text-status-warning'>
                        {categoryTag(active, t).label}
                        {active.priority === 'urgent'
                          ? ` · ${t('messages.priorityHigh')}`
                          : ''}
                      </span>
                      {active.priority === 'urgent' ? (
                        <span className='rounded bg-surface-container-high px-2 py-0.5 font-label-sm text-secondary'>
                          {t('messages.bannerOn')}
                        </span>
                      ) : null}
                    </div>
                    <h2 className='mt-1 font-headline-md font-semibold tracking-tight text-on-surface'>
                      {active.title}
                    </h2>
                  </div>
                  <div className='flex items-center gap-space-xs self-start'>
                    <button
                      type='button'
                      title={t('messages.copyResend')}
                      onClick={() => toast.message(t('messages.copyResend'))}
                      className='rounded-lg p-2 text-foreground-muted-light transition-colors hover:bg-surface-subtle-light hover:text-on-surface'
                    >
                      <MaterialIcon name='content_copy' size={18} />
                    </button>
                    <button
                      type='button'
                      title={t('messages.cancelBroadcast')}
                      onClick={() =>
                        toast.message(t('messages.cancelBroadcast'))
                      }
                      className='rounded-lg p-2 text-foreground-muted-light transition-colors hover:bg-status-destructive-bg-light hover:text-status-destructive'
                    >
                      <MaterialIcon name='cancel_schedule_send' size={18} />
                    </button>
                  </div>
                </div>

                <div className='grid grid-cols-2 gap-space-md rounded-lg bg-surface-subtle-light/50 p-space-md sm:grid-cols-3'>
                  <div className='flex flex-col'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.metaAudience')}
                    </span>
                    <span className='mt-0.5 font-body-md-medium text-on-surface'>
                      {audienceLabel(active, t)}
                    </span>
                  </div>
                  <div className='flex flex-col'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.metaDelivered')}
                    </span>
                    <span className='mt-0.5 font-body-md-medium text-on-surface'>
                      {active.recipientCount != null
                        ? t('messages.metaActivated', {
                            count: active.recipientCount,
                          })
                        : dash}
                    </span>
                  </div>
                  <div className='flex flex-col'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.metaSender')}
                    </span>
                    <span className='mt-0.5 font-body-md-medium text-on-surface'>
                      {active.senderId
                        ? `${active.senderId} (${t('messages.metaSenderSelf')})`
                        : t('messages.metaSenderSelf')}
                    </span>
                  </div>
                  <div className='flex flex-col'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.metaTime')}
                    </span>
                    <span className='mt-1 font-code-sm text-on-surface'>
                      {formatDateTime(active.createdAt, i18n.language)}
                    </span>
                  </div>
                  <div className='flex flex-col'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.metaAuditId')}
                    </span>
                    <span className='mt-1 font-code-sm text-secondary'>
                      {auditId(active)}
                    </span>
                  </div>
                  <div className='flex flex-col'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.metaChannel')}
                    </span>
                    <span className='mt-0.5 font-body-md-medium text-on-surface'>
                      {t('messages.metaChannelValue')}
                    </span>
                  </div>
                </div>
              </SurfaceCard>

              <SurfaceCard className='flex flex-col gap-space-md p-space-lg'>
                <div className='flex flex-col justify-between gap-space-sm sm:flex-row sm:items-center'>
                  <div className='flex items-center gap-space-sm'>
                    <span className='flex h-8 w-8 items-center justify-center rounded-lg bg-surface-container-high text-secondary'>
                      <MaterialIcon name='mark_email_read' size={18} />
                    </span>
                    <div>
                      <h4 className='font-headline-sm text-on-surface'>
                        {t('messages.receiptTitle')}
                      </h4>
                      <p className='font-label-sm text-foreground-muted-light'>
                        {t('messages.receiptHint')}
                      </p>
                    </div>
                  </div>
                  <div className='flex flex-wrap items-center gap-space-xs'>
                    <Button
                      variant='secondary'
                      size='sm'
                      onClick={() => toast.success(t('messages.exportReceipt'))}
                    >
                      <MaterialIcon name='download' size={16} />
                      {t('messages.exportReceipt')}
                    </Button>
                    <Button
                      size='sm'
                      onClick={() =>
                        toast.message(
                          t('messages.urgeUnread', { count: unreadCount })
                        )
                      }
                    >
                      <MaterialIcon name='notifications_active' size={16} />
                      {t('messages.urgeUnread', { count: unreadCount })}
                    </Button>
                  </div>
                </div>

                <div className='space-y-2'>
                  <div className='flex flex-wrap items-center justify-between gap-2 font-label-sm'>
                    <div className='flex items-center gap-2'>
                      <span className='size-2.5 rounded-full bg-secondary' />
                      <span className='font-medium text-on-surface'>
                        {t('messages.confirmedRead', {
                          count: readCount,
                          rate: pct(readRatio),
                        })}
                      </span>
                    </div>
                    <div className='flex items-center gap-2'>
                      <span className='size-2.5 rounded-full bg-surface-container-high' />
                      <span className='text-foreground-muted-light'>
                        {t('messages.pendingRead', {
                          count: unreadCount,
                          rate: pct(unreadRatio),
                        })}
                      </span>
                    </div>
                  </div>
                  <div className='flex h-3 w-full overflow-hidden rounded-full bg-surface-subtle-light'>
                    <div
                      className='h-full bg-secondary transition-all duration-500'
                      style={{ width: `${Math.min(100, readRatio * 100)}%` }}
                    />
                  </div>
                </div>

                <div className='grid grid-cols-1 gap-space-sm pt-space-xs text-center sm:grid-cols-3'>
                  <div className='rounded-lg bg-surface-subtle-light/40 p-2.5'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.queueSuccess')}
                    </span>
                    <div className='mt-0.5 font-body-md-medium text-status-success'>
                      {formatRate(active.deliveryRate, dash)}
                      {active.recipientCount != null
                        ? ` (${active.recipientCount - undelivered}/${active.recipientCount})`
                        : ''}
                    </div>
                  </div>
                  <div className='rounded-lg bg-surface-subtle-light/40 p-2.5'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.medianReach')}
                    </span>
                    <div className='mt-0.5 font-body-md-medium text-on-surface'>
                      {t('messages.medianReachValue')}
                    </div>
                  </div>
                  <div className='rounded-lg bg-surface-subtle-light/40 p-2.5'>
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('messages.undelivered')}
                    </span>
                    <div className='mt-0.5 font-body-md-medium text-foreground-muted-light'>
                      {t('messages.undeliveredValue', { count: undelivered })}
                    </div>
                  </div>
                </div>
              </SurfaceCard>

              <SurfaceCard className='p-space-lg'>
                <h4 className='mb-3 font-headline-sm text-on-surface'>
                  {t('messages.bodyPreview')}
                </h4>
                <MarkdownBody content={active.body} />
              </SurfaceCard>
            </>
          ) : (
            <SurfaceCard className='p-5'>
              <EmptyPanel
                title={t('common.empty')}
                description={t('messages.emptyDetail')}
              />
            </SurfaceCard>
          )}
        </div>
      </div>
    </div>
  )
}
