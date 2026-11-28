import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import type { Position } from '@/types/system'
import { cn } from '@/lib/utils'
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
import { MaterialIcon } from '@/components/business/material-icon'

type AuditKind = 'entry' | 'exit' | 'secondary' | 'quota'
type FilterKind = 'all' | AuditKind
type RangeKey = '30' | '90' | '180' | 'all'
type Translate = (key: string, options?: Record<string, unknown>) => string

type AuditEvent = {
  id: string
  kind: AuditKind
  at: string
  operator: string
  operatorCode: string
  ip: string
  person?: string
  initials?: string
  employeeNo?: string
  fromTitle?: string
  toTitle?: string
  ticket?: string
  until?: string
  primary?: string
  fromQuota?: number
  toQuota?: number
  destination?: string
}

const LEDGER: Record<FilterKind, number> = {
  all: 38,
  entry: 21,
  exit: 9,
  secondary: 5,
  quota: 3,
}

const FILTERS: FilterKind[] = ['all', 'entry', 'exit', 'secondary', 'quota']
const RANGES: RangeKey[] = ['30', '90', '180', 'all']

const FILTER_LABEL: Record<FilterKind, string> = {
  all: 'positions.audit.filterAll',
  entry: 'positions.audit.filterEntry',
  exit: 'positions.audit.filterExit',
  secondary: 'positions.audit.filterSecondary',
  quota: 'positions.audit.filterQuota',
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
  secondary: 'positions.audit.kindSecondary',
  quota: 'positions.audit.kindQuota',
}

const KIND_THEME: Record<
  AuditKind,
  { icon: string; dot: string; badge: string; pip: string }
> = {
  entry: {
    icon: 'login',
    dot: 'bg-status-success-bg-light text-status-success',
    badge: 'bg-status-success-bg-light text-status-success',
    pip: 'bg-status-success',
  },
  secondary: {
    icon: 'assignment_ind',
    dot: 'bg-status-info-bg-light text-status-info',
    badge: 'bg-status-info-bg-light text-status-info',
    pip: 'bg-status-info',
  },
  quota: {
    icon: 'pie_chart',
    dot: 'bg-secondary-fixed text-secondary',
    badge: 'bg-secondary-fixed text-on-secondary-fixed',
    pip: 'bg-secondary',
  },
  exit: {
    icon: 'logout',
    dot: 'bg-status-warning-bg-light text-status-warning',
    badge: 'bg-status-warning-bg-light text-status-warning',
    pip: 'bg-status-warning',
  },
}

export function PositionAuditDrawer({
  position,
  onClose,
}: {
  position: Position
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [kind, setKind] = useState<FilterKind>('all')
  const [range, setRange] = useState<RangeKey>('90')
  const [keyword, setKeyword] = useState('')
  const [spinning, setSpinning] = useState(false)
  const displayName = position.grade
    ? t('positions.audit.targetNamed', {
        name: position.name,
        grade: position.grade,
      })
    : position.name
  const filled = position.members
  const quota =
    position.capacity && position.capacity > 0 ? position.capacity : filled
  const events = useMemo(
    () => buildEvents(displayName, t),
    [displayName, t]
  )
  const visible = events.filter((event) => {
    if (kind !== 'all' && event.kind !== kind) return false
    if (!withinRange(event.at, range)) return false
    const query = keyword.trim().toLowerCase()
    if (!query) return true
    return haystack(event).includes(query)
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

  function refresh() {
    setKind('all')
    setRange('90')
    setKeyword('')
    setSpinning(true)
    window.setTimeout(() => setSpinning(false), 700)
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
        t('positions.audit.csvTime'),
        t('positions.audit.csvSubject'),
        t('positions.audit.csvOperator'),
        t('positions.audit.csvIp'),
      ],
      ...visible.map((event) => [
        event.id,
        t(KIND_LABEL[event.kind]),
        formatStamp(event.at),
        subjectOf(event),
        `${event.operator} (${event.operatorCode})`,
        event.ip,
      ]),
    ])
    toast.success(t('positions.audit.exported'))
  }

  return (
    <div className='fixed inset-0 z-50 flex justify-end'>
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
        className='relative z-10 flex h-screen w-full max-w-[710px] animate-in flex-col bg-surface-container-lowest shadow-2xl slide-in-from-right duration-300'
      >
        <div className='flex flex-col gap-4 bg-surface-light p-6 shadow-sm'>
          <div className='flex items-start justify-between gap-2'>
            <div className='flex min-w-0 flex-col gap-1'>
              <div className='flex flex-wrap items-center gap-2'>
                <span className='flex size-7 items-center justify-center rounded bg-secondary-fixed text-secondary'>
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
              <Button
                variant='secondary'
                size='sm'
                title={t('positions.audit.refreshTitle')}
                className='h-auto bg-surface-subtle-light px-2.5 py-1.5 font-body-sm text-foreground-muted-light hover:bg-surface-container hover:text-on-surface'
                leftIcon={
                  <MaterialIcon
                    name='sync'
                    size={16}
                    className={cn(spinning && 'animate-spin')}
                  />
                }
                onClick={refresh}
              >
                <span className='hidden sm:inline'>
                  {t('positions.audit.refresh')}
                </span>
              </Button>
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
                className='ml-1 size-8 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                onClick={onClose}
              >
                <MaterialIcon name='close' size={22} />
              </Button>
            </div>
          </div>

          <div className='grid grid-cols-2 gap-1 pt-1 sm:grid-cols-4'>
            <article className='flex flex-col justify-between rounded-lg bg-surface-muted-light p-2'>
              <span className='font-label-sm text-foreground-muted-light'>
                {t('positions.audit.metricChanges')}
              </span>
              <p className='mt-1 flex items-baseline gap-1'>
                <span className='font-headline-sm font-semibold text-on-surface'>
                  {LEDGER.all}
                </span>
                <span className='font-label-sm text-foreground-muted-light'>
                  {t('positions.audit.metricEvents')}
                </span>
              </p>
            </article>
            <article className='flex flex-col justify-between rounded-lg bg-surface-muted-light p-2'>
              <span className='font-label-sm text-foreground-muted-light'>
                {t('positions.audit.metricHeadcount')}
              </span>
              <p className='mt-1 flex items-baseline gap-1'>
                <span className='font-headline-sm font-semibold text-secondary'>
                  {filled}
                </span>
                <span className='font-label-sm text-foreground-muted-light'>
                  {t('positions.audit.metricQuota', { count: quota })}
                </span>
              </p>
            </article>
            <article className='flex flex-col justify-between rounded-lg bg-surface-muted-light p-2'>
              <span className='font-label-sm text-foreground-muted-light'>
                {t('positions.audit.metricNet')}
              </span>
              <p className='mt-1 flex items-baseline gap-1'>
                <span className='font-headline-sm font-semibold text-status-success'>
                  {t('positions.audit.metricNetValue')}
                </span>
                <span className='font-label-sm font-medium text-status-success'>
                  {t('positions.audit.metricNetDetail')}
                </span>
              </p>
            </article>
            <article className='flex flex-col justify-between rounded-lg bg-surface-muted-light p-2'>
              <span className='font-label-sm text-foreground-muted-light'>
                {t('positions.audit.metricCompliance')}
              </span>
              <p className='mt-1 flex items-center gap-1 text-status-success'>
                <MaterialIcon name='verified' size={16} />
                <span className='font-label-sm font-medium'>
                  {t('positions.audit.metricComplianceValue')}
                </span>
              </p>
            </article>
          </div>
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2 bg-surface-subtle-light px-6 py-2'>
          <div className='flex items-center gap-1.5 overflow-x-auto pb-0.5 text-nowrap'>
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
                {t(FILTER_LABEL[id])} ({LEDGER[id]})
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

        <div className='flex flex-1 flex-col gap-4 overflow-y-auto bg-surface px-6 py-4'>
          {visible.length === 0 ? (
            <p className='py-12 text-center font-body-sm text-foreground-muted-light'>
              {t('positions.audit.empty')}
            </p>
          ) : (
            visible.map((event, index) => (
              <TimelineCard
                key={event.id}
                event={event}
                last={index === visible.length - 1}
                onTicket={() => toast.message(t('common.previewOnly'))}
              />
            ))
          )}
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2 bg-surface-container-lowest p-4 shadow-[0_-4px_12px_rgba(0,0,0,0.04)]'>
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
              leftIcon={<MaterialIcon name='print' size={16} />}
              onClick={() => toast.success(t('positions.audit.printed'))}
            >
              {t('positions.audit.print')}
            </Button>
          </div>
        </div>
      </aside>
    </div>
  )
}

function TimelineCard({
  event,
  last,
  onTicket,
}: {
  event: AuditEvent
  last: boolean
  onTicket: () => void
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
            {event.kind === 'entry' ? (
              <Badge className='rounded bg-secondary-fixed px-2 py-0.5 font-label-sm font-medium text-on-secondary-fixed'>
                {t('positions.audit.primaryAppointment')}
              </Badge>
            ) : null}
            <span className='font-code-sm text-foreground-muted-light'>
              #{event.id}
            </span>
          </div>
          <span className='font-code-sm text-foreground-muted-light'>
            {formatStamp(event.at)}
          </span>
        </div>
        <TimelineBody event={event} onTicket={onTicket} />
        <div className='flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-foreground-muted-light'>
          <div className='flex flex-wrap items-center gap-2'>
            <span>
              {t('positions.audit.operator')}
              <strong className='font-medium text-on-surface-variant'>
                {event.operator} ({event.operatorCode})
              </strong>
            </span>
            <span>·</span>
            <span className='font-code-sm'>IP: {event.ip}</span>
          </div>
          <span className='inline-flex items-center gap-0.5 text-status-success'>
            <MaterialIcon name='verified_user' size={12} />
            {t('positions.audit.signed')}
          </span>
        </div>
      </article>
    </div>
  )
}

function TimelineBody({
  event,
  onTicket,
}: {
  event: AuditEvent
  onTicket: () => void
}) {
  const { t } = useTranslation()
  if (event.kind === 'entry') {
    return (
      <>
        <div className='flex flex-col gap-2 rounded bg-surface-muted-light p-2'>
          <div className='flex items-center justify-between gap-2'>
            <Person
              initials={event.initials ?? ''}
              name={event.person ?? ''}
              employeeNo={event.employeeNo ?? ''}
              avatarClass='bg-secondary-fixed text-on-secondary-fixed'
            />
            <span className='rounded bg-status-success-bg-light px-2 py-0.5 font-label-sm font-medium text-status-success'>
              {t('positions.audit.effective')}
            </span>
          </div>
          <div className='flex flex-wrap items-center gap-2 pt-1 font-body-sm text-on-surface-variant'>
            <span className='text-foreground-muted-light line-through'>
              {event.fromTitle}
            </span>
            <MaterialIcon
              name='trending_flat'
              size={16}
              className='text-secondary'
            />
            <span className='font-body-md-medium text-secondary'>
              {event.toTitle}
            </span>
          </div>
        </div>
        <div className='flex flex-col gap-1.5 pt-1 text-xs text-foreground-muted-light'>
          <div className='flex flex-wrap items-center gap-1'>
            <MaterialIcon name='receipt_long' size={14} />
            <span>{t('positions.audit.ticket')}</span>
            <button
              type='button'
              className='font-code-sm text-secondary hover:underline'
              onClick={onTicket}
            >
              #{event.ticket}
            </button>
            <span>{t('positions.audit.ticketNote')}</span>
          </div>
          <div className='flex flex-wrap items-center gap-1'>
            <MaterialIcon
              name='security_update_good'
              size={14}
              className='text-status-success'
            />
            <span>{t('positions.audit.permission')}</span>
            <span className='text-on-surface'>
              {t('positions.audit.permissionBody')}
            </span>
          </div>
        </div>
      </>
    )
  }

  if (event.kind === 'secondary') {
    return (
      <div className='flex flex-col gap-2 rounded bg-surface-muted-light p-2'>
        <div className='flex items-center justify-between gap-2'>
          <Person
            initials={event.initials ?? ''}
            name={event.person ?? ''}
            employeeNo={event.employeeNo ?? ''}
            avatarClass='bg-surface-container text-on-surface'
          />
          <span className='font-code-sm text-foreground-muted-light'>
            {t('positions.audit.validUntil', { date: event.until })}
          </span>
        </div>
        <div className='flex flex-col gap-1 text-xs text-on-surface-variant'>
          <div>
            {t('positions.audit.primaryRole')}
            <span className='font-body-md-medium text-on-surface'>
              {event.primary}
            </span>
          </div>
          <div>
            {t('positions.audit.secondaryRole')}
            <span className='font-body-md-medium text-secondary'>
              {event.toTitle}
            </span>
            {' · '}
            {t('positions.audit.secondaryMission')}
          </div>
        </div>
      </div>
    )
  }

  if (event.kind === 'quota') {
    const delta = (event.toQuota ?? 0) - (event.fromQuota ?? 0)
    return (
      <div className='flex flex-col gap-2 rounded bg-surface-muted-light p-2'>
        <div className='flex flex-wrap items-center gap-4'>
          <div className='flex flex-col'>
            <span className='text-[11px] text-foreground-muted-light'>
              {t('positions.audit.oldQuota')}
            </span>
            <span className='font-headline-sm text-foreground-muted-light line-through'>
              {t('positions.audit.people', { count: event.fromQuota })}
            </span>
          </div>
          <MaterialIcon
            name='arrow_forward'
            size={20}
            className='text-secondary'
          />
          <div className='flex flex-col'>
            <span className='text-[11px] font-medium text-secondary'>
              {t('positions.audit.newQuota')}
            </span>
            <span className='font-headline-sm font-semibold text-secondary'>
              {t('positions.audit.people', { count: event.toQuota })}{' '}
              <span className='font-label-sm font-medium text-status-success'>
                {t('positions.audit.expand', { count: delta })}
              </span>
            </span>
          </div>
        </div>
        <p className='text-xs leading-relaxed text-foreground-muted-light'>
          {t('positions.audit.quotaReason')}
        </p>
      </div>
    )
  }

  return (
    <div className='flex flex-col gap-2 rounded bg-surface-muted-light p-2'>
      <div className='flex items-center justify-between gap-2'>
        <Person
          initials={event.initials ?? ''}
          name={event.person ?? ''}
          employeeNo={event.employeeNo ?? ''}
          avatarClass='bg-surface-container text-foreground-muted-light'
        />
        <span className='rounded bg-surface-container px-2 py-0.5 font-label-sm text-foreground-muted-light'>
          {t('positions.audit.movedOut')}
        </span>
      </div>
      <div className='flex flex-col gap-1 text-xs text-on-surface-variant'>
        <div className='flex flex-wrap items-center gap-1.5'>
          <span className='text-foreground-muted-light'>
            {t('positions.audit.destination')}
          </span>
          <span className='text-on-surface'>{event.destination}</span>
        </div>
        <div className='flex items-center gap-1 pt-0.5 text-status-warning'>
          <MaterialIcon name='lock_reset' size={14} />
          <span>
            {t('positions.audit.privilegeLead')}
            {t('positions.audit.privilegeBody')}
          </span>
        </div>
      </div>
    </div>
  )
}

function Person({
  initials,
  name,
  employeeNo,
  avatarClass,
}: {
  initials: string
  name: string
  employeeNo: string
  avatarClass: string
}) {
  return (
    <div className='flex items-center gap-2'>
      <span
        className={cn(
          'flex size-7 items-center justify-center rounded-full font-label-sm font-semibold',
          avatarClass
        )}
      >
        {initials}
      </span>
      <div>
        <span className='font-body-md-medium text-on-surface'>{name}</span>
        <span className='ml-1 font-code-sm text-foreground-muted-light'>
          {employeeNo}
        </span>
      </div>
    </div>
  )
}

function buildEvents(displayName: string, t: Translate): AuditEvent[] {
  return [
    {
      id: 'REC-884920',
      kind: 'entry',
      at: '2026-10-24T10:45:12',
      operator: t('positions.audit.opSuper'),
      operatorCode: 'SUPER_ADMIN',
      ip: '192.168.10.88',
      person: t('positions.audit.personChen'),
      initials: t('positions.audit.personChenInitials'),
      employeeNo: 'DEV-0108',
      fromTitle: t('positions.audit.fromTitle'),
      toTitle: displayName,
      ticket: 'HR-TRANS-20261023-09',
    },
    {
      id: 'REC-883109',
      kind: 'secondary',
      at: '2026-10-22T14:20:00',
      operator: t('positions.audit.opLi'),
      operatorCode: 'SEC_ADMIN',
      ip: '10.200.1.42',
      person: t('positions.audit.personLin'),
      initials: t('positions.audit.personLinInitials'),
      employeeNo: 'DEV-0089',
      until: '2027-04-26',
      primary: t('positions.audit.primaryHome'),
      toTitle: displayName,
    },
    {
      id: 'REC-879412',
      kind: 'quota',
      at: '2026-10-15T09:30:15',
      operator: t('positions.audit.opSuper'),
      operatorCode: 'SUPER_ADMIN',
      ip: '192.168.10.88',
      fromQuota: 12,
      toQuota: 15,
    },
    {
      id: 'REC-876201',
      kind: 'exit',
      at: '2026-09-30T18:00:22',
      operator: t('positions.audit.opWang'),
      operatorCode: 'HR_BP',
      ip: '192.168.12.10',
      person: t('positions.audit.personZhang'),
      initials: t('positions.audit.personZhangInitials'),
      employeeNo: 'DEV-0045',
      destination: t('positions.audit.exitDestination'),
    },
  ]
}

function haystack(event: AuditEvent) {
  return [
    event.id,
    event.operator,
    event.operatorCode,
    event.ip,
    event.person,
    event.employeeNo,
    event.ticket,
    event.destination,
    event.toTitle,
    event.fromTitle,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

function subjectOf(event: AuditEvent) {
  if (event.person) return `${event.person} ${event.employeeNo ?? ''}`.trim()
  if (event.kind === 'quota') return `${event.fromQuota} -> ${event.toQuota}`
  return event.id
}

function withinRange(at: string, range: RangeKey) {
  if (range === 'all') return true
  const time = new Date(at).getTime()
  if (Number.isNaN(time)) return true
  const days = range === '30' ? 30 : range === '90' ? 90 : 180
  return Date.now() - time <= days * 86_400_000
}

function formatStamp(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function downloadCsv(filename: string, rows: string[][]) {
  const body = rows
    .map((row) =>
      row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')
    )
    .join('\n')
  const blob = new Blob([`\uFEFF${body}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
