import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { tasksApi } from '@/api/process'
import { departmentsApi, profileApi, rolesApi, usersApi } from '@/api/system'
import {
  SEED_DEPARTMENTS,
  SEED_OVERVIEW_AUDITS,
  SEED_OVERVIEW_TODOS,
  SEED_ROLES,
  SEED_USERS,
} from '@/lib/demo-seed'
import { withSeed } from '@/lib/seeded-list'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { RefreshButton } from '@/components/business/refresh-button'
import { StatCard } from '@/components/business/stat-card'
import { SurfaceCard } from '@/components/business/surface-card'
import { useAuditDrawer } from '@/components/providers/audit-drawer-context'

const ACTIONS = [
  {
    to: '/system/users',
    glyph: 'person_add',
    titleKey: 'overview.createUser',
    hintKey: 'overview.createUserHint',
  },
  {
    to: '/system/roles',
    glyph: 'tune',
    titleKey: 'overview.configRoles',
    hintKey: 'overview.configRolesHint',
  },
  {
    to: '/system/dictionaries',
    glyph: 'library_books',
    titleKey: 'overview.maintainDict',
    hintKey: 'overview.maintainDictHint',
  },
  {
    to: '/messages/compose',
    glyph: 'campaign',
    titleKey: 'overview.sendNotice',
    hintKey: 'overview.sendNoticeHint',
  },
  {
    to: '/settings/appearance',
    glyph: 'palette',
    titleKey: 'overview.appearance',
    hintKey: 'overview.appearanceHint',
  },
  {
    to: '/system/audit',
    glyph: 'file_download',
    titleKey: 'overview.exportAudit',
    hintKey: 'overview.exportAuditHint',
  },
] as const

const TODO_TONE: Record<string, { badgeClass: string; iconClass: string }> = {
  urgent: {
    badgeClass: 'bg-status-destructive-bg-light text-status-destructive',
    iconClass: 'bg-status-destructive-bg-light text-status-destructive',
  },
  review: {
    badgeClass: 'bg-status-warning-bg-light text-status-warning',
    iconClass: 'bg-status-warning-bg-light text-status-warning',
  },
  confirm: {
    badgeClass: 'bg-status-info-bg-light text-status-info',
    iconClass: 'bg-status-info-bg-light text-status-info',
  },
  normal: {
    badgeClass: 'bg-surface-subtle-light text-foreground-muted-light',
    iconClass: 'bg-surface-subtle-light text-foreground-muted-light',
  },
}

export function OverviewPage() {
  const { t } = useTranslation()
  const { open: openAudit } = useAuditDrawer()
  const profile = useQuery({ queryKey: ['profile'], queryFn: profileApi.get })
  const users = useQuery({ queryKey: ['users'], queryFn: usersApi.list })
  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: departmentsApi.list,
  })
  const roles = useQuery({ queryKey: ['roles'], queryFn: rolesApi.list })
  const processPending = useQuery({
    queryKey: ['process-tasks', 'PENDING', 'overview'],
    queryFn: () => tasksApi.mine({ status: 'PENDING', current: 1, size: 1 }),
  })

  const usersSeeded = withSeed(users.data, SEED_USERS, {
    error: users.error,
    pending: users.isPending,
  })
  const deptsSeeded = withSeed(departments.data, SEED_DEPARTMENTS, {
    error: departments.error,
    pending: departments.isPending,
  })
  const rolesSeeded = withSeed(roles.data, SEED_ROLES, {
    error: roles.error,
    pending: roles.isPending,
  })

  const name = profile.data?.nickname || profile.data?.username || t('brand')
  const userCount = usersSeeded.items.length
  const active = usersSeeded.items.filter((user) => user.enabled).length
  const disabled = usersSeeded.items.filter((user) => !user.enabled).length
  const deptCount = deptsSeeded.items.length
  const roleCount = rolesSeeded.items.length
  const builtin = rolesSeeded.items.filter((role) => role.systemBuiltin).length
  const custom = rolesSeeded.items.filter((role) => !role.systemBuiltin).length
  const processTodoCount = Number(processPending.data?.total ?? 0)
  const processUrgentCount = 0
  const todos = SEED_OVERVIEW_TODOS
  const audits = SEED_OVERVIEW_AUDITS
  const anySeeded =
    usersSeeded.seeded || deptsSeeded.seeded || rolesSeeded.seeded

  return (
    <div className='space-y-space-lg'>
      {anySeeded ? (
        <div className='flex flex-wrap items-center gap-2 font-body-sm text-foreground-muted-light'>
          <DemoMark />
          <span>
            统计区在接口无数据时已注入演示种子，便于对照设计稿查看版式。
          </span>
        </div>
      ) : null}

      <section className='rounded-xl border border-border-light/60 bg-surface-container-lowest p-space-lg shadow-sm'>
        <div className='flex flex-wrap items-start justify-between gap-space-md'>
          <div className='space-y-space-xs'>
            <div className='flex flex-wrap items-center gap-space-sm'>
              <h1 className='font-headline-lg tracking-tight text-foreground-light'>
                {t('overview.greeting', { name })}
              </h1>
              <span className='inline-flex items-center gap-1.5 rounded-full bg-status-success-bg-light px-2.5 py-0.5 font-label-sm text-status-success'>
                <span className='h-1.5 w-1.5 animate-pulse rounded-full bg-status-success' />
                {t('overview.running')}
              </span>
            </div>
            <p className='flex flex-wrap items-center gap-space-md font-body-sm text-foreground-muted-light'>
              <span className='inline-flex items-center gap-1'>
                <MaterialIcon name='schedule' size={15} />
                {t('overview.lastLoginAt', {
                  time: formatDateTime(
                    profile.data?.lastLoginTime ?? '2026-11-26T09:12:00+08:00'
                  ),
                })}
              </span>
              <span className='inline-flex items-center gap-1'>
                <MaterialIcon name='router' size={15} />
                {t('overview.lastLoginIp', {
                  ip: profile.data?.lastLoginIp ?? '10.12.0.18',
                })}
              </span>
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <RefreshButton
              spinning={
                users.isFetching || departments.isFetching || roles.isFetching
              }
              label={t('common.refresh')}
              onClick={() => {
                void users.refetch()
                void departments.refetch()
                void roles.refetch()
              }}
            />
            <div className='relative'>
              <details className='group'>
                <summary className='inline-flex cursor-pointer list-none items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 font-body-sm text-primary-foreground'>
                  <MaterialIcon name='near_me' size={16} />
                  {t('overview.quickNav')}
                  <MaterialIcon name='expand_more' size={16} />
                </summary>
                <div className='absolute right-0 z-20 mt-1 w-44 rounded-xl border border-border-light bg-surface-container-lowest p-1 shadow-md'>
                  {[
                    ['/system/users', 'overview.userList'],
                    ['/system/roles', 'overview.permissionMatrix'],
                    ['/system/dictionaries', 'overview.dictEnum'],
                    ['/settings/account', 'overview.preferences'],
                  ].map(([to, key]) => (
                    <Link
                      key={to}
                      to={to}
                      className='block rounded-lg px-2.5 py-1.5 font-body-sm text-on-surface hover:bg-surface-container-low'
                    >
                      {t(key)}
                    </Link>
                  ))}
                </div>
              </details>
            </div>
          </div>
        </div>
      </section>

      <div className='grid gap-space-md sm:grid-cols-2 xl:grid-cols-4'>
        <StatCard
          title={t('overview.users')}
          glyph='group'
          value={userCount.toLocaleString()}
          unit='人'
          chips={
            <>
              <span className='rounded-full bg-status-success-bg-light px-2 py-0.5 font-label-sm text-status-success'>
                {t('overview.active', { count: active })}
              </span>
              <span className='rounded-full bg-surface-subtle-light px-2 py-0.5 font-label-sm text-foreground-muted-light'>
                {t('overview.disabled', { count: disabled })}
              </span>
            </>
          }
          footer={{ to: '/system/users', label: t('overview.gotoUsers') }}
          meta={
            userCount > 0
              ? `Active ${((active / userCount) * 100).toFixed(1)}%`
              : undefined
          }
        />
        <StatCard
          title={t('overview.orgNodes')}
          glyph='account_tree'
          value={deptCount.toLocaleString()}
          unit='个'
          chips={
            <span className='font-body-sm text-foreground-muted-light'>
              {t('overview.departments')}
            </span>
          }
          footer={{ to: '/system/departments', label: t('overview.viewDepts') }}
          meta='Depth'
        />
        <StatCard
          title={t('overview.roles')}
          glyph='admin_panel_settings'
          value={roleCount.toLocaleString()}
          unit='个'
          chips={
            <>
              <span className='inline-flex items-center gap-0.5 rounded-full bg-surface-subtle-light px-2 py-0.5 font-label-sm'>
                <MaterialIcon name='lock' size={12} />
                {t('overview.builtin', { count: builtin })}
              </span>
              <span className='rounded-full bg-surface-subtle-light px-2 py-0.5 font-label-sm'>
                {t('overview.custom', { count: custom })}
              </span>
            </>
          }
          footer={{ to: '/system/roles', label: t('overview.configRoles') }}
          meta='RBAC'
        />
        <StatCard
          title={t('overview.processTodos')}
          glyph='pending_actions'
          value={processTodoCount.toLocaleString()}
          unit='个'
          chips={
            <span className='rounded-full bg-status-destructive-bg-light px-2 py-0.5 font-label-sm text-status-destructive'>
              {t('overview.processUrgent', { count: processUrgentCount })}
            </span>
          }
          footer={{
            to: '/process/tasks',
            label: t('overview.viewProcessTodos'),
          }}
          meta='BPM'
        />
      </div>

      <section className='space-y-space-sm'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='flex items-center gap-space-xs'>
            <span className='font-headline-sm text-foreground-light'>
              {t('overview.quickActions')}
            </span>
            <span className='font-label-sm text-foreground-muted-light'>
              Quick Actions
            </span>
          </div>
          <span className='font-label-sm text-foreground-muted-light'>
            {t('overview.quickActionsHint')}
          </span>
        </div>
        <div className='grid grid-cols-2 gap-space-sm sm:grid-cols-3 lg:grid-cols-6'>
          {ACTIONS.map((item) => {
            const className =
              'group flex flex-col items-start rounded-xl border border-border-light/60 bg-surface-container-lowest p-space-md shadow-sm transition-all hover:bg-surface-container-low hover:shadow-md'
            const body = (
              <>
                <span className='mb-space-sm flex h-9 w-9 items-center justify-center rounded-lg bg-surface-subtle-light text-foreground-light transition-colors group-hover:bg-primary group-hover:text-on-primary'>
                  <MaterialIcon name={item.glyph} size={20} />
                </span>
                <span className='font-body-md-medium text-on-surface'>
                  {t(item.titleKey)}
                </span>
                <span className='mt-1 font-label-sm text-foreground-muted-light'>
                  {t(item.hintKey)}
                </span>
              </>
            )
            if (item.to === '/system/audit') {
              return (
                <button
                  key={item.to}
                  type='button'
                  className={className}
                  onClick={() => openAudit()}
                >
                  {body}
                </button>
              )
            }
            return (
              <Link key={item.to} to={item.to} className={className}>
                {body}
              </Link>
            )
          })}
        </div>
      </section>

      <SurfaceCard className='space-y-space-md border border-border-light/60 p-space-lg'>
        <div className='flex flex-wrap items-center justify-between gap-2 border-b border-border-light/60 pb-space-sm'>
          <div className='flex items-center gap-space-sm'>
            <div className='rounded-lg bg-status-warning-bg-light p-1.5 text-status-warning'>
              <MaterialIcon name='pending_actions' size={20} />
            </div>
            <div>
              <div className='flex items-center gap-2'>
                <h2 className='font-headline-sm text-foreground-light'>
                  {t('overview.todos')}
                </h2>
                <Badge tone='destructive'>
                  {t('overview.todoCount', { count: todos.length })}
                </Badge>
              </div>
              <p className='font-body-sm text-foreground-muted-light'>
                {t('overview.todosHint')}
              </p>
            </div>
          </div>
          <div className='flex gap-2'>
            <Button variant='outline' size='sm'>
              <MaterialIcon name='filter_list' size={16} />
              {t('overview.allTypes')}
            </Button>
            <Button size='sm'>
              <MaterialIcon name='done_all' size={16} />
              {t('overview.handleAll')}
            </Button>
          </div>
        </div>
        {todos.length === 0 ? (
          <EmptyPanel dense description={t('overview.todoEmpty')} />
        ) : (
          <ul className='divide-y divide-border-light/60'>
            {todos.map((item) => {
              const tone = TODO_TONE[item.tone] ?? TODO_TONE.normal
              return (
                <li
                  key={item.id}
                  className='flex flex-col justify-between gap-space-sm rounded-lg px-space-xs py-3.5 transition-colors hover:bg-surface-subtle-light/40 md:flex-row md:items-center'
                >
                  <div className='flex items-start gap-3'>
                    <span
                      className={cn('mt-0.5 rounded-lg p-1.5', tone.iconClass)}
                    >
                      <MaterialIcon name={item.icon} size={18} />
                    </span>
                    <div className='min-w-0 space-y-0.5'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <span className='font-body-md-medium text-on-surface'>
                          {item.title}
                        </span>
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 font-body-md-medium font-label-sm',
                            tone.badgeClass
                          )}
                        >
                          {item.tag}
                        </span>
                      </div>
                      <p className='font-body-sm text-foreground-muted-light'>
                        {item.desc}
                      </p>
                      <p className='pt-0.5 font-label-sm text-foreground-muted-light'>
                        {item.meta}
                      </p>
                    </div>
                  </div>
                  <div className='flex shrink-0 items-center gap-2 md:self-center'>
                    <button
                      type='button'
                      className='rounded-lg bg-surface-subtle-light px-3 py-1.5 font-body-sm text-on-surface transition-colors hover:bg-surface-container-low'
                    >
                      {item.secondaryAction}
                    </button>
                    <button
                      type='button'
                      className='rounded-lg bg-primary px-3 py-1.5 font-body-sm text-on-primary transition-colors hover:opacity-90'
                    >
                      {item.primaryAction}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </SurfaceCard>

      <div className='grid gap-space-md lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,1fr)]'>
        <SurfaceCard className='border border-border-light/60 p-space-md'>
          <div className='mb-space-sm flex flex-wrap items-start justify-between gap-2'>
            <div>
              <h2 className='flex items-center gap-2 font-headline-sm text-foreground-light'>
                <MaterialIcon
                  name='manage_search'
                  size={20}
                  className='text-foreground-muted-light'
                />
                {t('overview.auditTitle')}
              </h2>
              <p className='font-body-sm text-foreground-muted-light'>
                {t('overview.auditHint')}
              </p>
            </div>
            <span className='rounded bg-surface-subtle-light px-2 py-0.5 font-code-sm text-foreground-muted-light'>
              {t('overview.realtime')}
            </span>
          </div>
          {audits.length === 0 ? (
            <EmptyPanel dense description={t('overview.auditEmpty')} />
          ) : (
            <div className='overflow-x-auto'>
              <table className='w-full text-left font-body-sm'>
                <thead>
                  <tr className='bg-surface-container-low/60 font-label-sm text-foreground-muted-light uppercase'>
                    <th className='px-3 py-2 font-medium'>
                      {t('overview.auditColModule')}
                    </th>
                    <th className='px-3 py-2 font-medium'>
                      {t('overview.auditColOperator')}
                    </th>
                    <th className='px-3 py-2 font-medium'>
                      {t('overview.auditColDetail')}
                    </th>
                    <th className='px-3 py-2 font-medium'>
                      {t('overview.auditColIp')}
                    </th>
                    <th className='px-3 py-2 font-medium'>
                      {t('overview.auditColStatus')}
                    </th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-border-light/60'>
                  {audits.map((row) => (
                    <tr key={row.id} className='align-top'>
                      <td className='px-3 py-3'>
                        <div className='flex items-center gap-2'>
                          <MaterialIcon
                            name={row.icon}
                            size={16}
                            className='text-foreground-muted-light'
                          />
                          <span className='font-body-md-medium text-on-surface'>
                            {row.module}
                          </span>
                        </div>
                      </td>
                      <td className='px-3 py-3 text-on-surface-variant'>
                        {row.operator}
                      </td>
                      <td className='max-w-70 px-3 py-3 text-on-surface-variant'>
                        {row.detail}
                      </td>
                      <td className='px-3 py-3 font-code-sm text-foreground-muted-light'>
                        {row.ip}
                      </td>
                      <td className='px-3 py-3'>
                        <div className='font-label-sm text-status-success'>
                          {row.status}
                        </div>
                        <div className='font-label-sm text-foreground-muted-light'>
                          {row.time}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className='mt-3 flex justify-end'>
            <button
              type='button'
              className='inline-flex items-center font-body-sm text-secondary'
              onClick={() => openAudit()}
            >
              {t('overview.viewAudit')}
              <MaterialIcon name='chevron_right' size={16} />
            </button>
          </div>
        </SurfaceCard>

        <div className='space-y-space-sm'>
          <SurfaceCard className='space-y-space-sm border border-border-light/60 p-space-md'>
            <div className='flex items-center gap-space-xs text-status-warning'>
              <MaterialIcon name='shield' size={22} />
              <h3 className='font-headline-sm text-foreground-light'>
                {t('overview.securityTitle')}
              </h3>
            </div>
            <div className='space-y-space-sm font-body-sm leading-relaxed text-on-surface-variant'>
              <div className='space-y-1 rounded-lg bg-surface-subtle-light p-space-sm'>
                <div className='flex items-center gap-1.5 font-body-md-medium text-on-surface'>
                  <MaterialIcon
                    name='lock'
                    size={16}
                    className='text-status-warning'
                  />
                  {t('overview.securityAdminTitle')}
                </div>
                <p className='font-label-sm text-foreground-muted-light'>
                  {t('overview.securityAdminBody')}
                </p>
              </div>
              <div className='space-y-1 rounded-lg bg-surface-subtle-light p-space-sm'>
                <div className='flex items-center gap-1.5 font-body-md-medium text-on-surface'>
                  <MaterialIcon
                    name='verified_user'
                    size={16}
                    className='text-secondary'
                  />
                  {t('overview.securityScopeTitle')}
                </div>
                <p className='font-label-sm text-foreground-muted-light'>
                  {t('overview.securityScopeBody')}
                </p>
              </div>
              <div className='flex items-center justify-between pt-space-xs font-label-sm text-foreground-muted-light'>
                <span>{t('overview.securityLevel')}</span>
                <span className='inline-flex items-center gap-1 font-body-md-medium text-status-success'>
                  <MaterialIcon name='check_circle' size={14} />
                  {t('overview.securityValidated')}
                </span>
              </div>
            </div>
          </SurfaceCard>

          <SurfaceCard className='border border-border-light/60 p-space-md'>
            <div className='font-label-sm text-foreground-muted-light'>
              VERSION
            </div>
            <div className='mt-1 font-body-md-medium'>v1.1.0-RELEASE</div>
            <div className='mt-2 flex flex-wrap gap-1.5'>
              {['Tailwind CSS', 'Radix Ethos', 'RBAC 2.0'].map((tag) => (
                <span
                  key={tag}
                  className='rounded bg-surface-subtle-light px-2 py-0.5 font-code-sm text-foreground-muted-light'
                >
                  {tag}
                </span>
              ))}
            </div>
          </SurfaceCard>
        </div>
      </div>
    </div>
  )
}
