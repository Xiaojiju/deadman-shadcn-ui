import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import type { Position } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { auditApi, type AdminChange } from '@/api/audit'
import { cn, formatDateTime, parseApiDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { RefreshButton } from '@/components/business/refresh-button'
import { UserIdentity } from '@/components/business/user-identity'
import type { UserIdentityData } from '@/components/business/user-identity-data'

type AuditKind = 'entry' | 'exit' | 'assign' | 'update'
type FilterKind = 'all' | AuditKind
type RangeKey = '30' | '90' | '180' | 'all'

type ChangeItem = {
  kind: string
  text: string
}

type AuditEvent = {
  id: string
  kind: AuditKind
  action: string
  at: string
  actor: UserIdentityData
  ip: string
  client?: string
  resourceName: string
  resourceCode: string
  changes: ChangeItem[]
  changesRaw: string
}

function toActorIdentity(item: AdminChange): UserIdentityData {
  const nickname = item.actorNickname?.trim()
  if (nickname) {
    return {
      name: nickname,
      avatarUrl: item.actorAvatarUrl,
    }
  }
  if ((item.actor ?? '').toLowerCase() === 'system') {
    return { name: 'system' }
  }
  // 无昵称时不回退展示 userCode，避免露出用户编号
  return { name: undefined, avatarUrl: item.actorAvatarUrl }
}

const FILTERS: FilterKind[] = ['all', 'entry', 'exit', 'assign', 'update']
const RANGES: RangeKey[] = ['30', '90', '180', 'all']

const FILTER_LABEL: Record<FilterKind, string> = {
  all: 'positions.audit.filterAll',
  entry: 'positions.audit.filterEntry',
  exit: 'positions.audit.filterExit',
  assign: 'positions.audit.filterAssign',
  update: 'positions.audit.filterUpdate',
}

const RANGE_LABEL: Record<RangeKey, string> = {
  '30': 'positions.audit.range30',
  '90': 'positions.audit.range90',
  '180': 'positions.audit.range180',
  all: 'positions.audit.rangeAll',
}

const KIND_LABEL: Record<AuditKind, string> = {
  entry: 'positions.audit.kindEntry',
  exit: 'positions.audit.kindExit',
  assign: 'positions.audit.kindAssign',
  update: 'positions.audit.kindUpdate',
}

const KIND_THEME: Record<
  AuditKind,
  { icon: string; dot: string; badge: string; pip: string }
> = {
  entry: {
    icon: 'add_circle',
    dot: 'bg-status-success-bg-light text-status-success',
    badge: 'bg-status-success-bg-light text-status-success',
    pip: 'bg-status-success',
  },
  exit: {
    icon: 'remove_circle',
    dot: 'bg-status-warning-bg-light text-status-warning',
    badge: 'bg-status-warning-bg-light text-status-warning',
    pip: 'bg-status-warning',
  },
  assign: {
    icon: 'group',
    dot: 'bg-status-info-bg-light text-status-info',
    badge: 'bg-status-info-bg-light text-status-info',
    pip: 'bg-status-info',
  },
  update: {
    icon: 'edit',
    dot: 'bg-secondary-fixed text-secondary',
    badge: 'bg-secondary-fixed text-on-secondary-fixed',
    pip: 'bg-secondary',
  },
}

function parseChanges(raw?: string | null): ChangeItem[] {
  if (!raw?.trim()) return []
  try {
    const data = JSON.parse(raw) as unknown
    if (!Array.isArray(data)) {
      return [{ kind: 'info', text: raw }]
    }
    return data.map((item) => {
      if (item && typeof item === 'object') {
        const row = item as Record<string, unknown>
        return {
          kind: String(row.kind ?? row.type ?? 'changed'),
          text: String(row.text ?? row.code ?? row.message ?? JSON.stringify(item)),
        }
      }
      return { kind: 'info', text: String(item) }
    })
  } catch {
    return [{ kind: 'info', text: raw }]
  }
}

function classify(item: AdminChange): AuditKind {
  const action = (item.action ?? '').toLowerCase()
  if (action === 'create') return 'entry'
  if (action === 'delete') return 'exit'
  if (action.includes('assign')) return 'assign'
  return 'update'
}

function mapChange(item: AdminChange): AuditEvent {
  return {
    id: String(item.id),
    kind: classify(item),
    action: item.action || '—',
    at: item.createTime || '',
    actor: toActorIdentity(item),
    ip: item.ip || '—',
    client: item.client ?? undefined,
    resourceName: item.resourceName || item.resourceCode || '—',
    resourceCode: item.resourceCode || '—',
    changes: parseChanges(item.changesJson),
    changesRaw: item.changesJson || '',
  }
}

function actorSearchText(actor: UserIdentityData) {
  return [actor.name, actor.username].filter(Boolean).join(' ')
}

/** 后端 LocalDateTime 友好的本地时间字符串（无时区后缀）。 */
function rangeStartParam(range: RangeKey) {
  if (range === 'all') return undefined
  const days = range === '30' ? 30 : range === '90' ? 90 : 180
  const date = new Date(Date.now() - days * 86_400_000)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function withinRange(at: string, range: RangeKey) {
  if (range === 'all' || !at) return true
  const time = parseApiDateTime(at)?.getTime() ?? Number.NaN
  if (Number.isNaN(time)) return true
  const days = range === '30' ? 30 : range === '90' ? 90 : 180
  return Date.now() - time <= days * 86_400_000
}

export function PositionAuditDrawer({
  position,
  onClose,
}: {
  position: Position
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const [kind, setKind] = useState<FilterKind>('all')
  const [range, setRange] = useState<RangeKey>('90')
  const [keyword, setKeyword] = useState('')
  const locale = i18n.language === 'en' ? 'en' : 'zh-CN'
  const displayName = position.grade
    ? t('positions.audit.targetNamed', {
        name: position.name,
        grade: position.grade,
      })
    : position.name
  const filled = position.members
  const quota =
    position.capacity && position.capacity > 0 ? position.capacity : filled
  const fromTime = useMemo(() => rangeStartParam(range), [range])

  const auditQuery = useQuery({
    queryKey: ['position-audit', position.id, fromTime],
    queryFn: () =>
      auditApi.position(position.id, {
        current: 1,
        size: 100,
        fromTime,
      }),
  })

  const events = useMemo(
    () => (auditQuery.data?.records ?? []).map(mapChange),
    [auditQuery.data?.records]
  )

  const ledger = useMemo(() => {
    const counts: Record<FilterKind, number> = {
      all: events.length,
      entry: 0,
      exit: 0,
      assign: 0,
      update: 0,
    }
    for (const event of events) counts[event.kind] += 1
    return counts
  }, [events])

  const net30 = useMemo(() => {
    let entry = 0
    let exit = 0
    for (const event of events) {
      if (!withinRange(event.at, '30')) continue
      if (event.kind === 'entry') entry += 1
      if (event.kind === 'exit') exit += 1
      if (event.kind === 'assign') {
        for (const change of event.changes) {
          const n = Number(change.text)
          if (!Number.isFinite(n) || n <= 0) continue
          if (change.kind === 'added') entry += n
          if (change.kind === 'removed') exit += n
        }
      }
    }
    return { entry, exit, net: entry - exit }
  }, [events])

  const visible = events.filter((event) => {
    if (kind !== 'all' && event.kind !== kind) return false
    if (!withinRange(event.at, range)) return false
    const query = keyword.trim().toLowerCase()
    if (!query) return true
    return [
      event.id,
      event.action,
      actorSearchText(event.actor),
      event.ip,
      event.resourceName,
      event.resourceCode,
      event.changesRaw,
      ...event.changes.map((item) => `${item.kind} ${item.text}`),
    ]
      .join(' ')
      .toLowerCase()
      .includes(query)
  })

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  async function refresh() {
    setKind('all')
    setRange('90')
    setKeyword('')
    await auditQuery.refetch()
    toast.success(t('positions.audit.refreshed'))
  }

  function exportLog() {
    if (visible.length === 0) {
      toast.error(t('common.noResult'))
      return
    }
    downloadCsv(`position-audit-${position.code}.csv`, [
      [
        t('positions.audit.csvRecord'),
        t('positions.audit.csvKind'),
        t('positions.audit.csvAction'),
        t('positions.audit.csvTime'),
        t('positions.audit.csvChanges'),
        t('positions.audit.csvOperator'),
        t('positions.audit.csvIp'),
      ],
      ...visible.map((event) => [
        event.id,
        t(KIND_LABEL[event.kind]),
        event.action,
        formatStamp(event.at),
        event.changes.map((item) => `${item.kind}:${item.text}`).join('; ') ||
          event.changesRaw,
        event.actor.name || '—',
        event.ip,
      ]),
    ])
    toast.success(t('positions.audit.exported'))
  }

  return createPortal(
    <div className='fixed inset-0 z-[100] flex justify-end'>
      <button
        type='button'
        className='absolute inset-0 bg-slate-900/40 backdrop-blur-sm'
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <aside
        role='dialog'
        aria-modal='true'
        aria-labelledby='position-audit-title'
        className='relative z-10 flex h-dvh max-h-dvh w-full max-w-177.5 animate-in flex-col bg-surface-container-lowest shadow-2xl duration-300 slide-in-from-right'
      >
        <div className='shrink-0 border-b border-border-light/60 bg-surface-light p-5 shadow-sm sm:p-6'>
          <div className='flex items-start justify-between gap-3'>
            <div className='min-w-0 flex-1 space-y-1.5'>
              <div className='flex flex-wrap items-center gap-2'>
                <span className='flex size-7 shrink-0 items-center justify-center rounded bg-secondary-fixed text-secondary'>
                  <MaterialIcon name='history_edu' size={20} />
                </span>
                <h2
                  id='position-audit-title'
                  className='font-headline-md text-on-surface'
                >
                  {t('positions.audit.title')}
                </h2>
                <Badge className='rounded bg-surface-container px-2 py-0.5 font-code-sm font-medium text-secondary'>
                  {t('positions.audit.live')}
                </Badge>
              </div>
              <p className='font-body-sm text-foreground-muted-light'>
                {t('positions.audit.subtitleLead')}{' '}
                <span className='font-body-md-medium text-on-surface'>
                  {displayName}
                </span>
                {' · '}
                <code className='font-code-sm text-on-surface-variant'>
                  {position.code}
                </code>{' '}
                {t('positions.audit.subtitleTail')}
              </p>
            </div>
            <div className='flex shrink-0 items-center gap-1.5'>
              <RefreshButton
                spinning={auditQuery.isFetching}
                label={t('common.refresh')}
                onClick={() => void refresh()}
              />
              <Button
                size='sm'
                title={t('positions.audit.exportTitle')}
                className='h-auto bg-secondary-fixed px-2.5 py-1.5 font-body-sm text-on-secondary-fixed hover:bg-secondary hover:text-on-secondary'
                leftIcon={<MaterialIcon name='file_download' size={16} />}
                onClick={exportLog}
              >
                <span className='hidden sm:inline'>
                  {t('positions.audit.export')}
                </span>
              </Button>
              <Button
                variant='ghost'
                size='icon'
                title={t('positions.audit.closeTitle')}
                aria-label={t('common.close')}
                className='size-8 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                onClick={onClose}
              >
                <MaterialIcon name='close' size={22} />
              </Button>
            </div>
          </div>

          <div className='mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4'>
            <MetricCard
              label={t('positions.audit.metricChanges')}
              value={String(ledger.all)}
              hint={t('positions.audit.metricEvents')}
            />
            <MetricCard
              label={t('positions.audit.metricHeadcount')}
              value={String(filled)}
              hint={t('positions.audit.metricQuota', { count: quota })}
              valueClass='text-secondary'
            />
            <MetricCard
              label={t('positions.audit.metricNet')}
              value={
                net30.net > 0
                  ? `+${net30.net}`
                  : String(net30.net)
              }
              hint={t('positions.audit.metricNetDetail', {
                in: net30.entry,
                out: net30.exit,
              })}
              valueClass={
                net30.net >= 0 ? 'text-status-success' : 'text-status-warning'
              }
            />
            <MetricCard
              label={t('positions.audit.metricSource')}
              value={t('positions.audit.metricSourceValue')}
              hint={t('positions.audit.metricSourceHint')}
            />
          </div>
        </div>

        <div className='flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border-light/60 bg-surface-subtle-light px-5 py-2.5 sm:px-6'>
          <div className='flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5 text-nowrap'>
            {FILTERS.map((id) => (
              <button
                key={id}
                type='button'
                aria-pressed={kind === id}
                className={cn(
                  'rounded-full px-2.5 py-1 font-label-sm transition-colors',
                  kind === id
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-light text-on-surface hover:bg-surface-container'
                )}
                onClick={() => setKind(id)}
              >
                {t(FILTER_LABEL[id])} ({ledger[id]})
              </button>
            ))}
          </div>
          <div className='flex w-full items-center gap-1 sm:w-auto'>
            <div className='relative min-w-0 flex-1 sm:w-44 sm:flex-none'>
              <MaterialIcon
                name='search'
                size={16}
                className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
              />
              <Input
                value={keyword}
                aria-label={t('positions.audit.searchPlaceholder')}
                placeholder={t('positions.audit.searchPlaceholder')}
                className='h-auto border-transparent bg-surface-light py-1 pr-2 pl-8 text-xs shadow-none focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-secondary/30'
                onChange={(event) => setKeyword(event.target.value)}
              />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger
                className='inline-flex items-center gap-1 rounded bg-surface-light px-2 py-1 font-label-sm text-foreground-muted-light hover:text-on-surface'
                aria-label={t(RANGE_LABEL[range])}
              >
                <MaterialIcon name='calendar_today' size={14} />
                <span>{t(RANGE_LABEL[range])}</span>
                <MaterialIcon name='expand_more' size={14} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end'>
                <DropdownMenuGroup>
                  {RANGES.map((id) => (
                    <DropdownMenuItem key={id} onClick={() => setRange(id)}>
                      {t(RANGE_LABEL[id])}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className='min-h-0 flex-1 overflow-y-auto bg-surface px-5 py-4 sm:px-6'>
          {auditQuery.isPending ? (
            <div className='flex min-h-48 items-center justify-center'>
              <EmptyPanel
                dense
                icon='hourglass_empty'
                title={t('common.loading')}
              />
            </div>
          ) : auditQuery.isError ? (
            <EmptyPanel
              icon='error'
              title={t('common.error')}
              description={
                auditQuery.error instanceof Error
                  ? auditQuery.error.message
                  : undefined
              }
              action={
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => void auditQuery.refetch()}
                >
                  {t('common.retry')}
                </Button>
              }
            />
          ) : visible.length === 0 ? (
            <EmptyPanel
              dense
              icon='policy'
              title={t('positions.audit.empty')}
              description={t('positions.audit.emptyHint')}
            />
          ) : (
            <div className='flex flex-col gap-4'>
              {visible.map((event, index) => (
                <TimelineCard
                  key={event.id}
                  event={event}
                  last={index === visible.length - 1}
                  locale={locale}
                />
              ))}
            </div>
          )}
        </div>

        <div className='flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border-light/60 bg-surface-container-lowest p-4 shadow-[0_-4px_12px_rgba(0,0,0,0.04)]'>
          <div className='flex items-center gap-1.5 text-xs text-foreground-muted-light'>
            <MaterialIcon
              name='gavel'
              size={18}
              className='text-status-success'
            />
            <span>{t('positions.audit.footer')}</span>
          </div>
          <div className='flex items-center gap-1'>
            <Button
              variant='secondary'
              size='sm'
              className='h-auto bg-surface-subtle-light px-3.5 py-1.5 font-body-sm text-on-surface hover:bg-surface-container'
              onClick={onClose}
            >
              {t('positions.audit.closeDrawer')}
            </Button>
            <Button
              size='sm'
              className='h-auto bg-secondary px-3.5 py-1.5 font-body-sm text-on-secondary shadow-sm hover:bg-secondary/90'
              leftIcon={<MaterialIcon name='ios_share' size={16} />}
              onClick={exportLog}
            >
              {t('positions.audit.export')}
            </Button>
          </div>
        </div>
      </aside>
    </div>,
    document.body
  )
}

function MetricCard({
  label,
  value,
  hint,
  valueClass,
}: {
  label: string
  value: string
  hint: string
  valueClass?: string
}) {
  return (
    <article className='flex flex-col justify-between rounded-lg bg-surface-muted-light p-2.5'>
      <span className='font-label-sm text-foreground-muted-light'>{label}</span>
      <p className='mt-1 flex flex-wrap items-baseline gap-1'>
        <span
          className={cn(
            'font-headline-sm font-semibold text-on-surface',
            valueClass
          )}
        >
          {value}
        </span>
        <span className='font-label-sm text-foreground-muted-light'>{hint}</span>
      </p>
    </article>
  )
}

function TimelineCard({
  event,
  last,
  locale,
}: {
  event: AuditEvent
  last: boolean
  locale: string
}) {
  const { t } = useTranslation()
  const theme = KIND_THEME[event.kind]
  return (
    <div className='relative pl-7'>
      {last ? null : (
        <span className='absolute top-3 bottom-0 left-2.5 w-0.5 bg-border-light' />
      )}
      <span
        className={cn(
          'absolute top-2 left-0 flex size-5 items-center justify-center rounded-full ring-4 ring-surface',
          theme.dot
        )}
      >
        <MaterialIcon name={theme.icon} size={12} />
      </span>
      <article className='flex flex-col gap-2 rounded-lg bg-surface-container-lowest p-4 shadow-sm transition-shadow hover:shadow-md'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='flex flex-wrap items-center gap-2'>
            <Badge
              className={cn(
                'gap-1 rounded px-2 py-0.5 font-label-sm font-medium',
                theme.badge
              )}
            >
              <span className={cn('size-1.5 rounded-full', theme.pip)} />
              {t(KIND_LABEL[event.kind])}
            </Badge>
            <span className='rounded bg-surface-container px-2 py-0.5 font-code-sm text-on-surface-variant'>
              {event.action}
            </span>
            <span className='font-code-sm text-foreground-muted-light'>
              #{event.id}
            </span>
          </div>
          <time className='font-code-sm text-foreground-muted-light'>
            {formatDateTime(event.at || undefined, locale)}
          </time>
        </div>

        <div className='rounded bg-surface-muted-light p-3'>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='font-body-md-medium text-on-surface'>
              {event.resourceName}
            </span>
            <code className='font-code-sm text-foreground-muted-light'>
              {event.resourceCode}
            </code>
          </div>
          {event.changes.length > 0 ? (
            <ul className='mt-2 space-y-1'>
              {event.changes.map((item, index) => (
                <li
                  key={`${event.id}-${index}`}
                  className='flex flex-wrap items-baseline gap-2 font-body-sm text-on-surface-variant'
                >
                  <span className='rounded bg-surface-container px-1.5 py-0.5 font-label-sm text-foreground-muted-light'>
                    {item.kind}
                  </span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className='mt-2 font-body-sm text-foreground-muted-light'>
              {t('positions.audit.noChangeDetail')}
            </p>
          )}
        </div>

        <div className='flex flex-wrap items-center justify-between gap-3 pt-0.5'>
          <div className='flex min-w-0 flex-wrap items-center gap-3'>
            <div className='flex min-w-0 items-center gap-2'>
              <span className='shrink-0 font-label-sm text-foreground-muted-light'>
                {t('positions.audit.operator')}
              </span>
              <UserIdentity
                size='sm'
                user={{
                  ...event.actor,
                  name:
                    event.actor.name === 'system'
                      ? t('positions.audit.systemActor')
                      : event.actor.name,
                }}
                showUsername={false}
                showDepartment={false}
                showPosition={false}
                emptyMeta={t('audit.unknownActor')}
              />
            </div>
            <span className='font-code-sm text-foreground-muted-light'>
              IP: {event.ip}
            </span>
          </div>
          <span className='inline-flex items-center gap-0.5 font-label-sm text-status-success'>
            <MaterialIcon name='verified_user' size={12} />
            {t('positions.audit.signed')}
          </span>
        </div>
      </article>
    </div>
  )
}

function formatStamp(value: string) {
  const date = parseApiDateTime(value)
  if (!date) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function downloadCsv(filename: string, rows: string[][]) {
  const body = rows
    .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
    .join('\n')
  const blob = new Blob([`\uFEFF${body}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
