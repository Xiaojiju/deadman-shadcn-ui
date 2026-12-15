import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { departmentsApi, rolesApi, type RoleUser } from '@/api/system'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AppPagination } from '@/components/business/app-pagination'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import {
  ScrollTable,
  StickyActionTd,
  StickyActionTh,
  StickySelectTd,
  StickySelectTh,
  TableTd,
  TableTh,
} from '@/components/business/scroll-table'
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
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'disabled'
  >('all')
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [assignOpen, setAssignOpen] = useState(false)

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return (members.data ?? []).filter((row) => {
      if (deptFilter !== 'all' && row.departmentName !== deptFilter)
        return false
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
    pageRows.length > 0 &&
    pageRows.every((row) => selected.includes(row.userId))
  const somePageChecked =
    !allPageChecked && pageRows.some((row) => selected.includes(row.userId))

  const remove = useMutation({
    mutationFn: (userIds: string[]) =>
      rolesApi.removeUsers(roleId, {
        userIds,
        notify: true,
        writeAudit: true,
      }),
    onSuccess: async (_data, userIds) => {
      toast.success(t('roles.membersRemoved', { count: userIds.length }))
      setSelected((current) => current.filter((id) => !userIds.includes(id)))
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['role-users', roleId] }),
        queryClient.invalidateQueries({ queryKey: ['roles'] }),
      ])
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  if (!canOpen('/system/roles')) return <Forbidden />

  const memberCount = members.data?.length ?? role?.members ?? 0
  const tableLoading = members.isPending
  const tableError = members.error

  return (
    <div className='flex w-full flex-col space-y-space-md pt-space-md pb-space-xl'>
      <div className='flex flex-wrap items-center gap-2 font-body-sm text-foreground-muted-light'>
        <Link
          to='/system/roles'
          className='inline-flex items-center gap-1 font-body-md-medium text-secondary hover:text-on-surface'
        >
          <MaterialIcon name='arrow_back' size={16} />
          {t('roles.membersBack')}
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
        <span className='font-body-md-medium text-on-surface'>
          {t('roles.membersTitle')}
        </span>
      </div>

      <PageHeader
        title={role?.name ?? t('roles.title')}
        badge={
          <>
            {role ? (
              role.enabled ? (
                <Badge tone='success'>{t('roles.statusActive')}</Badge>
              ) : (
                <Badge tone='destructive'>{t('roles.statusStopped')}</Badge>
              )
            ) : null}
            {role?.code ? <Badge tone='brand'>{role.code}</Badge> : null}
            {!members.isPending ? (
              <Badge>{t('roles.memberCount', { count: memberCount })}</Badge>
            ) : null}
          </>
        }
        description={role?.description || t('roles.membersNoDesc')}
        actions={
          <>
            <Button
              variant='outline'
              disabled={tableLoading || Boolean(tableError)}
              onClick={() =>
                downloadCsv(
                  `role-${role?.code ?? roleId}-users.csv`,
                  filtered
                )
              }
            >
              <MaterialIcon name='download' size={16} />
              {t('roles.membersExport')}
            </Button>
            <Button
              disabled={!role}
              onClick={() => setAssignOpen(true)}
            >
              <MaterialIcon name='add' size={16} />
              {t('roles.batchAssign')}
            </Button>
          </>
        }
      />

      <section className='flex flex-col justify-between gap-space-md md:flex-row md:items-center'>
        <div className='flex flex-1 flex-wrap items-center gap-space-sm'>
          <div className='relative w-full sm:w-64'>
            <MaterialIcon
              name='search'
              size={18}
              className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-muted-light'
            />
            <Input
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value)
                setPage(1)
              }}
              placeholder={t('roles.membersSearchPlaceholder')}
              className='h-9 border-input bg-transparent pl-9 shadow-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20'
            />
          </div>
          <Select
            value={deptFilter}
            onValueChange={(value) => {
              setDeptFilter(value)
              setPage(1)
            }}
          >
            <SelectTrigger className='h-9 cursor-pointer rounded-lg border-input bg-transparent px-3 font-body-md text-body-md text-on-surface shadow-none'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position='popper'>
              <SelectGroup>
                <SelectItem value='all'>{t('roles.assignDeptAll')}</SelectItem>
                {deptOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select
            value={statusFilter}
            onValueChange={(value) => {
              setStatusFilter(value as 'all' | 'active' | 'disabled')
              setPage(1)
            }}
          >
            <SelectTrigger className='h-9 cursor-pointer rounded-lg border-input bg-transparent px-3 font-body-md text-body-md text-on-surface shadow-none'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position='popper'>
              <SelectGroup>
                <SelectItem value='all'>
                  {t('roles.membersStatusAll')}
                </SelectItem>
                <SelectItem value='active'>
                  {t('roles.membersStatusActive')}
                </SelectItem>
                <SelectItem value='disabled'>
                  {t('roles.membersStatusDisabled')}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className='flex shrink-0 items-center gap-space-sm'>
          <button
            type='button'
            disabled={
              selected.length === 0 || remove.isPending || tableLoading
            }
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
          <RefreshButton
            spinning={members.isFetching}
            label={t('common.refresh')}
            onClick={() => void members.refetch()}
          />
        </div>
      </section>

      {tableError ? (
        <PageStatus
          error={tableError}
          onRetry={() => void members.refetch()}
        />
      ) : (
        <>
          <section className='overflow-hidden rounded-xl bg-surface-container-lowest shadow-sm'>
            <ScrollTable
              minWidth={960}
              loading={tableLoading}
              className='rounded-none border-0'
            >
              <thead>
                <tr>
                  <StickySelectTh className='w-12'>
                    <Checkbox
                      checked={
                        allPageChecked
                          ? true
                          : somePageChecked
                            ? 'indeterminate'
                            : false
                      }
                      disabled={tableLoading}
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
                  </StickySelectTh>
                  <TableTh>{t('roles.membersColUser')}</TableTh>
                  <TableTh>{t('roles.membersColStatus')}</TableTh>
                  <TableTh>{t('roles.membersColAssigned')}</TableTh>
                  <StickyActionTh className='text-right'>
                    {t('roles.membersColActions')}
                  </StickyActionTh>
                </tr>
              </thead>
              <tbody>
                {!tableLoading && pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className='px-space-md py-10'>
                      <EmptyPanel
                        dense
                        title={t('common.empty')}
                        description={t('common.noResult')}
                      />
                    </td>
                  </tr>
                ) : null}
                {!tableLoading
                  ? pageRows.map((row) => {
                      const checked = selected.includes(row.userId)
                      return (
                        <tr
                          key={row.userId}
                          className='h-16 transition-colors hover:bg-surface-muted-light/70'
                        >
                          <StickySelectTd>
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
                          </StickySelectTd>
                          <TableTd>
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
                          </TableTd>
                          <TableTd>
                            {row.status === 1 ? (
                              <span className='inline-flex items-center rounded-md bg-status-success-bg-light px-2 py-0.5 font-label-sm text-label-sm text-status-success'>
                                {t('roles.membersStatusActive')}
                              </span>
                            ) : (
                              <span className='inline-flex items-center rounded-md bg-status-destructive-bg-light px-2 py-0.5 font-label-sm text-label-sm text-status-destructive'>
                                {t('roles.membersStatusDisabled')}
                              </span>
                            )}
                          </TableTd>
                          <TableTd>
                            <span className='font-code-sm text-code-sm text-foreground-muted-light'>
                              {formatAssigned(row.assignedAt)}
                              {' · '}
                              {row.assignedBy || '—'}
                            </span>
                          </TableTd>
                          <StickyActionTd className='text-right'>
                            <button
                              type='button'
                              className='cursor-pointer font-body-sm text-body-sm text-status-destructive hover:underline'
                              disabled={remove.isPending}
                              onClick={() => remove.mutate([row.userId])}
                            >
                              {t('roles.membersRemoveOne')}
                            </button>
                          </StickyActionTd>
                        </tr>
                      )
                    })
                  : null}
              </tbody>
            </ScrollTable>
          </section>

          <section className='flex flex-col gap-space-md'>
            <AppPagination
              page={pageSafe}
              pageSize={PAGE_SIZE}
              total={filtered.length}
              onPageChange={setPage}
              className='rounded-xl border-0 bg-surface-container-lowest px-4'
            />
            <div className='flex items-center gap-space-sm rounded-lg bg-status-info-bg-light px-space-md py-space-sm text-status-info dark:bg-status-info-bg-dark/40'>
              <MaterialIcon name='info' size={18} className='shrink-0' />
              <span className='font-body-sm text-body-sm'>
                {t('roles.membersTokenHint')}
              </span>
            </div>
          </section>
        </>
      )}

      {assignOpen && role ? (
        <RoleAssignUsersDialog
          key={role.id}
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
    </div>
  )
}
