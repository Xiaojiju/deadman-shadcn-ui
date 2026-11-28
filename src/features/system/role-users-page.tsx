import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import {
  departmentsApi,
  rolesApi,
  type RoleUser,
} from '@/api/system'
import { cn } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { UserIdentity } from '@/components/business/user-identity'
import { RoleAssignUsersDialog } from '@/features/system/role-assign-users-dialog'

const PAGE_SIZE = 10

function formatAssigned(iso?: string) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function downloadCsv(filename: string, rows: RoleUser[]) {
  const header = [
    'nickname',
    'userCode',
    'username',
    'departmentName',
    'positionName',
    'status',
    'assignedAt',
    'assignedBy',
  ]
  const lines = [
    header.join(','),
    ...rows.map((row) =>
      [
        row.nickname,
        row.userCode,
        row.username ?? '',
        row.departmentName,
        row.positionName ?? '',
        row.status === 1 ? 'active' : 'disabled',
        row.assignedAt ?? '',
        row.assignedBy ?? '',
      ]
        .map((cell) => `"${String(cell).split('"').join('""')}"`)
        .join(',')
    ),
  ]
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function RoleUsersPage() {
  const { t } = useTranslation()
  const { canOpen } = useAuthority()
  const queryClient = useQueryClient()
  const { roleId } = useParams({ from: '/_app/system/roles_/$roleId/users' })

  const roles = useQuery({ queryKey: ['roles'], queryFn: rolesApi.list })
  const members = useQuery({
    queryKey: ['role-users', roleId],
    queryFn: () => rolesApi.listUsers(roleId),
    enabled: Boolean(roleId),
  })
  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: departmentsApi.list,
  })

  const role = useMemo(
    () => (roles.data ?? []).find((item) => item.id === roleId),
    [roleId, roles.data]
  )

  const [keyword, setKeyword] = useState('')
  const [deptFilter, setDeptFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>(
    'all'
  )
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [assignOpen, setAssignOpen] = useState(false)

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return (members.data ?? []).filter((row) => {
      if (deptFilter !== 'all' && row.departmentName !== deptFilter) return false
      if (statusFilter === 'active' && row.status !== 1) return false
      if (statusFilter === 'disabled' && row.status === 1) return false
      if (!q) return true
      const blob = [
        row.nickname,
        row.username,
        row.userCode,
        row.departmentName,
        row.positionName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return blob.includes(q)
    })
  }, [deptFilter, keyword, members.data, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageSafe = Math.min(page, totalPages)
  const pageRows = filtered.slice(
    (pageSafe - 1) * PAGE_SIZE,
    pageSafe * PAGE_SIZE
  )

  const deptOptions = useMemo(() => {
    const names = new Set<string>()
    for (const row of members.data ?? []) {
      if (row.departmentName) names.add(row.departmentName)
    }
    for (const dept of departments.data ?? []) {
      if (dept.name) names.add(dept.name)
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'zh-CN'))
  }, [departments.data, members.data])

  const allPageChecked =
    pageRows.length > 0 && pageRows.every((row) => selected.includes(row.userId))
  const somePageChecked =
    !allPageChecked &&
    pageRows.some((row) => selected.includes(row.userId))

  const remove = useMutation({
    mutationFn: (userIds: string[]) =>
      rolesApi.removeUsers(roleId, {
        userIds,
        notify: true,
        writeAudit: true,
      }),
    onSuccess: async (_data, userIds) => {
      toast.success(t('roles.membersRemoved', { count: userIds.length }))
      setSelected((current) =>
        current.filter((id) => !userIds.includes(id))
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['role-users', roleId] }),
        queryClient.invalidateQueries({ queryKey: ['roles'] }),
      ])
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  if (!canOpen('/system/roles')) return <Forbidden />

  return (
    <PageStatus
      loading={roles.isPending || members.isPending}
      error={roles.error || members.error}
      onRetry={() => {
        void roles.refetch()
        void members.refetch()
      }}
    >
      <div className='mx-auto w-full max-w-[1200px] space-y-space-lg pb-space-xl pt-space-md'>
        <div className='flex flex-wrap items-center justify-between gap-space-md'>
          <div className='flex flex-wrap items-center gap-space-md'>
            <Link
              to='/system/roles'
              className='inline-flex items-center gap-space-xs rounded-lg bg-surface-container-lowest px-space-sm py-space-xs font-body-md-medium text-body-md-medium text-on-surface shadow-sm transition-colors hover:bg-surface-subtle-light'
            >
              <MaterialIcon name='arrow_back' size={18} />
              <span>{t('roles.membersBack')}</span>
            </Link>
            <nav
              aria-label='Breadcrumb'
              className='flex items-center gap-space-xs font-body-sm text-body-sm text-foreground-muted-light'
            >
              <Link
                to='/overview'
                className='transition-colors hover:text-on-surface'
              >
                {t('nav.overview')}
              </Link>
              <span className='text-outline-variant'>/</span>
              <span>{t('nav.system')}</span>
              <span className='text-outline-variant'>/</span>
              <Link
                to='/system/roles'
                className='transition-colors hover:text-on-surface'
              >
                {t('nav.roles')}
              </Link>
              <span className='text-outline-variant'>/</span>
              <span className='font-body-md-medium text-body-md-medium text-on-surface'>
                {t('roles.membersCrumb', {
                  name: role?.name ?? '—',
                })}
              </span>
            </nav>
          </div>
        </div>

        <section className='flex flex-col justify-between gap-space-lg rounded-xl bg-surface-container-lowest p-space-lg shadow-sm lg:flex-row lg:items-center'>
          <div className='max-w-2xl space-y-space-sm'>
            <div className='flex flex-wrap items-center gap-space-sm'>
              <h1 className='font-headline-lg text-headline-lg tracking-tight text-on-surface'>
                {role?.name ?? t('roles.title')}
              </h1>
              {role?.enabled ? (
                <span className='inline-flex items-center gap-1 rounded-full bg-status-success-bg-light px-2.5 py-0.5 font-label-sm text-label-sm text-status-success'>
                  <span className='size-1.5 rounded-full bg-status-success' />
                  {t('roles.statusActive')}
                </span>
              ) : (
                <span className='inline-flex items-center gap-1 rounded-full bg-status-destructive-bg-light px-2.5 py-0.5 font-label-sm text-label-sm text-status-destructive'>
                  {t('roles.statusStopped')}
                </span>
              )}
              {role?.code ? (
                <span className='rounded bg-surface-subtle-light px-2 py-0.5 font-code-sm text-code-sm text-on-surface-variant'>
                  {role.code}
                </span>
              ) : null}
            </div>
            <p className='font-body-md text-body-md text-foreground-muted-light'>
              {role?.description || t('roles.membersNoDesc')}
            </p>
          </div>
          <div className='flex shrink-0 flex-wrap items-center gap-space-md'>
            <div className='flex items-center gap-space-sm rounded-lg bg-surface-container-low px-space-md py-space-sm'>
              <MaterialIcon name='group' size={20} className='text-secondary' />
              <div className='flex flex-col'>
                <span className='font-label-sm text-label-sm text-foreground-muted-light'>
                  {t('roles.membersLinkedLabel')}
                </span>
                <span className='font-headline-sm text-headline-sm text-on-surface'>
                  {t('roles.memberCount', {
                    count: members.data?.length ?? role?.members ?? 0,
                  })}
                </span>
              </div>
            </div>
            <div className='flex items-center gap-space-sm'>
              <button
                type='button'
                className='inline-flex items-center gap-space-xs rounded-lg bg-surface-subtle-light px-space-md py-space-sm font-body-md-medium text-body-md-medium text-on-surface transition-colors hover:bg-surface-container-low'
                onClick={() =>
                  downloadCsv(
                    `role-${role?.code ?? roleId}-users.csv`,
                    filtered
                  )
                }
              >
                <MaterialIcon name='download' size={18} />
                <span>{t('roles.membersExport')}</span>
              </button>
              <button
                type='button'
                className='inline-flex items-center gap-space-xs rounded-lg bg-primary px-space-md py-space-sm font-body-md-medium text-body-md-medium text-on-primary shadow-sm transition-all hover:opacity-90 active:scale-[0.99]'
                onClick={() => setAssignOpen(true)}
              >
                <MaterialIcon name='add' size={18} />
                <span>{t('roles.batchAssign')}</span>
              </button>
            </div>
          </div>
        </section>

        <section className='flex flex-col justify-between gap-space-md md:flex-row md:items-center'>
          <div className='flex flex-1 flex-wrap items-center gap-space-sm'>
            <div className='relative w-full sm:w-64'>
              <MaterialIcon
                name='search'
                size={18}
                className='pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted-light'
              />
              <Input
                value={keyword}
                onChange={(event) => {
                  setKeyword(event.target.value)
                  setPage(1)
                }}
                placeholder={t('roles.membersSearchPlaceholder')}
                className='h-9 border-0 bg-surface-container-lowest pl-9 shadow-sm focus-visible:ring-0'
              />
            </div>
            <div className='relative'>
              <select
                className='h-9 cursor-pointer appearance-none rounded-lg bg-surface-container-lowest pl-3 pr-8 font-body-md text-body-md text-on-surface shadow-sm outline-none'
                value={deptFilter}
                onChange={(event) => {
                  setDeptFilter(event.target.value)
                  setPage(1)
                }}
              >
                <option value='all'>{t('roles.assignDeptAll')}</option>
                {deptOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <MaterialIcon
                name='expand_more'
                size={18}
                className='pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-foreground-muted-light'
              />
            </div>
            <div className='relative'>
              <select
                className='h-9 cursor-pointer appearance-none rounded-lg bg-surface-container-lowest pl-3 pr-8 font-body-md text-body-md text-on-surface shadow-sm outline-none'
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(
                    event.target.value as 'all' | 'active' | 'disabled'
                  )
                  setPage(1)
                }}
              >
                <option value='all'>{t('roles.membersStatusAll')}</option>
                <option value='active'>{t('roles.membersStatusActive')}</option>
                <option value='disabled'>
                  {t('roles.membersStatusDisabled')}
                </option>
              </select>
              <MaterialIcon
                name='expand_more'
                size={18}
                className='pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-foreground-muted-light'
              />
            </div>
          </div>
          <div className='flex shrink-0 items-center gap-space-sm'>
            <button
              type='button'
              disabled={selected.length === 0 || remove.isPending}
              className={cn(
                'inline-flex h-9 items-center gap-space-xs rounded-lg bg-status-destructive-bg-light px-space-md font-body-md-medium text-body-md-medium text-status-destructive transition-all hover:opacity-90',
                selected.length === 0 && 'pointer-events-none opacity-50'
              )}
              onClick={() => remove.mutate(selected)}
            >
              <MaterialIcon name='person_remove' size={18} />
              <span>
                {selected.length > 0
                  ? t('roles.membersBatchRemoveCount', {
                      count: selected.length,
                    })
                  : t('roles.membersBatchRemove')}
              </span>
            </button>
            <button
              type='button'
              aria-label={t('common.refresh')}
              className='inline-flex size-9 items-center justify-center rounded-lg bg-surface-container-lowest text-foreground-muted-light shadow-sm transition-colors hover:bg-surface-subtle-light hover:text-on-surface'
              onClick={() => void members.refetch()}
            >
              <MaterialIcon name='refresh' size={18} />
            </button>
          </div>
        </section>

        <section className='overflow-hidden rounded-xl bg-surface-container-lowest shadow-sm'>
          <div className='overflow-x-auto'>
            <table className='w-full border-collapse text-left'>
              <thead>
                <tr className='h-10 bg-surface-muted-light'>
                  <th className='w-12 px-space-md py-2'>
                    <Checkbox
                      checked={
                        allPageChecked
                          ? true
                          : somePageChecked
                            ? 'indeterminate'
                            : false
                      }
                      onCheckedChange={(value) => {
                        if (value === true) {
                          setSelected((current) => [
                            ...new Set([
                              ...current,
                              ...pageRows.map((row) => row.userId),
                            ]),
                          ])
                        } else {
                          const drop = new Set(
                            pageRows.map((row) => row.userId)
                          )
                          setSelected((current) =>
                            current.filter((id) => !drop.has(id))
                          )
                        }
                      }}
                    />
                  </th>
                  <th
                    colSpan={2}
                    className='px-space-md py-2 font-label-sm text-label-sm uppercase tracking-wider text-foreground-muted-light'
                  >
                    {t('roles.membersColUser')}
                  </th>
                  <th className='px-space-md py-2 font-label-sm text-label-sm uppercase tracking-wider text-foreground-muted-light'>
                    {t('roles.membersColStatus')}
                  </th>
                  <th className='px-space-md py-2 font-label-sm text-label-sm uppercase tracking-wider text-foreground-muted-light'>
                    {t('roles.membersColAssigned')}
                  </th>
                  <th className='px-space-md py-2 text-right font-label-sm text-label-sm uppercase tracking-wider text-foreground-muted-light'>
                    {t('roles.membersColActions')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className='px-space-md py-10'>
                      <EmptyPanel
                        dense
                        title={t('common.empty')}
                        description={t('common.noResult')}
                      />
                    </td>
                  </tr>
                ) : (
                  pageRows.map((row) => {
                    const checked = selected.includes(row.userId)
                    return (
                      <tr
                        key={row.userId}
                        className='h-16 transition-colors hover:bg-surface-muted-light/70'
                      >
                        <td className='px-space-md py-3'>
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(value) =>
                              setSelected((current) =>
                                value === true
                                  ? [...current, row.userId]
                                  : current.filter((id) => id !== row.userId)
                              )
                            }
                          />
                        </td>
                        <td className='px-space-md py-3' colSpan={2}>
                          <UserIdentity
                            size='lg'
                            user={{
                              name: row.nickname,
                              username: row.username,
                              code: row.userCode,
                              avatarUrl: row.avatarUrl,
                              department: row.departmentName,
                              position: row.positionName,
                            }}
                            showUsername
                            emptyMeta={t('common.dash')}
                          />
                        </td>
                        <td className='px-space-md py-3'>
                          {row.status === 1 ? (
                            <span className='inline-flex items-center rounded-md bg-status-success-bg-light px-2 py-0.5 font-label-sm text-label-sm text-status-success'>
                              {t('roles.membersStatusActive')}
                            </span>
                          ) : (
                            <span className='inline-flex items-center rounded-md bg-status-destructive-bg-light px-2 py-0.5 font-label-sm text-label-sm text-status-destructive'>
                              {t('roles.membersStatusDisabled')}
                            </span>
                          )}
                        </td>
                        <td className='px-space-md py-3'>
                          <span className='font-code-sm text-code-sm text-foreground-muted-light'>
                            {formatAssigned(row.assignedAt)}
                            {' · '}
                            {row.assignedBy || '—'}
                          </span>
                        </td>
                        <td className='px-space-md py-3 text-right'>
                          <button
                            type='button'
                            className='cursor-pointer font-body-sm text-body-sm text-status-destructive hover:underline'
                            disabled={remove.isPending}
                            onClick={() => remove.mutate([row.userId])}
                          >
                            {t('roles.membersRemoveOne')}
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className='flex flex-col gap-space-md'>
          <div className='flex flex-col justify-between gap-space-md sm:flex-row sm:items-center'>
            <div className='font-body-sm text-body-sm text-foreground-muted-light'>
              {t('roles.membersPager', {
                total: filtered.length,
                size: PAGE_SIZE,
              })}
            </div>
            <div className='flex items-center gap-space-xs'>
              <button
                type='button'
                disabled={pageSafe <= 1}
                className={cn(
                  'inline-flex size-8 items-center justify-center rounded-lg bg-surface-container-lowest text-foreground-muted-light shadow-sm',
                  pageSafe <= 1 && 'cursor-not-allowed opacity-50'
                )}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                <MaterialIcon name='chevron_left' size={18} />
              </button>
              {Array.from({ length: totalPages }, (_, index) => index + 1)
                .slice(
                  Math.max(0, pageSafe - 3),
                  Math.max(0, pageSafe - 3) + 5
                )
                .map((num) => (
                  <button
                    key={num}
                    type='button'
                    className={cn(
                      'inline-flex size-8 items-center justify-center rounded-lg font-label-md text-label-md shadow-sm transition-colors',
                      num === pageSafe
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container-lowest text-on-surface hover:bg-surface-subtle-light'
                    )}
                    onClick={() => setPage(num)}
                  >
                    {num}
                  </button>
                ))}
              <button
                type='button'
                disabled={pageSafe >= totalPages}
                className={cn(
                  'inline-flex size-8 items-center justify-center rounded-lg bg-surface-container-lowest text-on-surface shadow-sm transition-colors hover:bg-surface-subtle-light',
                  pageSafe >= totalPages && 'cursor-not-allowed opacity-50'
                )}
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
              >
                <MaterialIcon name='chevron_right' size={18} />
              </button>
            </div>
          </div>
          <div className='flex items-center gap-space-sm rounded-lg bg-status-info-bg-light px-space-md py-space-sm text-status-info dark:bg-status-info-bg-dark/40'>
            <MaterialIcon name='info' size={18} className='shrink-0' />
            <span className='font-body-sm text-body-sm'>
              {t('roles.membersTokenHint')}
            </span>
          </div>
        </section>
      </div>

      {assignOpen && role ? (
        <RoleAssignUsersDialog
          role={role}
          onClose={() => setAssignOpen(false)}
          onSaved={async () => {
            setAssignOpen(false)
            await Promise.all([
              queryClient.invalidateQueries({
                queryKey: ['role-users', roleId],
              }),
              queryClient.invalidateQueries({ queryKey: ['roles'] }),
            ])
          }}
        />
      ) : null}
    </PageStatus>
  )
}
