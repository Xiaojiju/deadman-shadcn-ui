import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Role, User } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { departmentsApi, positionsApi, rolesApi, usersApi } from '@/api/system'
import {
  SEED_DEPARTMENTS,
  SEED_POSITIONS,
  SEED_ROLES,
  SEED_USERS,
} from '@/lib/demo-seed'
import {
  generateStrongPassword,
  isPasswordAcceptable,
  scorePassword,
  type PasswordStrength,
} from '@/lib/password'
import { withSeed } from '@/lib/seeded-list'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AppPagination } from '@/components/business/app-pagination'
import { DemoMark } from '@/components/business/demo-mark'
import { DepartmentOrgTree } from '@/components/business/department-org-tree'
import { collectDepartmentDescendantIds } from '@/components/business/department-tree-data'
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
import { SurfaceCard } from '@/components/business/surface-card'
import {
  SplitLayout,
  SplitMain,
  SplitSide,
} from '@/components/business/split-pane'
import { UserIdentity } from '@/components/business/user-identity'
import { toUserIdentity } from '@/components/business/user-identity-data'
import { UserFormDialog } from '@/features/system/user-form-dialog'
import { UserSecurityDialog } from '@/features/system/user-security-dialog'

type StatusFilter = 'all' | 'enabled' | 'disabled' | 'protected'

export function UsersPage() {
  const { t, i18n } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: departmentsApi.list,
  })
  const [keyword, setKeyword] = useState('')
  const [appliedKeyword, setAppliedKeyword] = useState('')
  const [editing, setEditing] = useState<User | 'new'>()
  const [accessUser, setAccessUser] = useState<{
    user: User
    panel: 'roles' | 'password'
  }>()
  const [securityUser, setSecurityUser] = useState<{
    user: User
    mode: 'disable' | 'enable' | 'delete'
  }>()
  const [status, setStatus] = useState<StatusFilter>('all')
  const [departmentId, setDepartmentId] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const importRef = useRef<HTMLInputElement>(null)
  // 列表职位/角色已由用户接口服务端拼接；目录仅表单/分配弹窗需要时再拉
  const positions = useQuery({
    queryKey: ['positions'],
    queryFn: positionsApi.list,
    enabled: Boolean(editing),
  })
  const roles = useQuery({
    queryKey: ['roles'],
    queryFn: rolesApi.list,
    enabled: Boolean(accessUser),
  })

  const departmentsSeeded = withSeed(departments.data, SEED_DEPARTMENTS, {
    error: departments.error,
    pending: departments.isPending,
  })
  const positionsSeeded = withSeed(positions.data, SEED_POSITIONS, {
    error: positions.error,
    pending: positions.isPending,
  })
  const rolesSeeded = withSeed(roles.data, SEED_ROLES, {
    error: roles.error,
    pending: roles.isPending,
  })

  const departmentIds = useMemo(() => {
    if (!departmentId) return undefined
    return [...collectDepartmentDescendantIds(departmentId, departmentsSeeded.items)]
  }, [departmentId, departmentsSeeded.items])

  const statusParam =
    status === 'enabled' ? 1 : status === 'disabled' ? 0 : undefined

  const users = useQuery({
    queryKey: [
      'users',
      'page',
      page,
      pageSize,
      appliedKeyword,
      status,
      departmentId,
    ],
    queryFn: async () => {
      // 「受保护」无独立后端状态：先拉一页较大结果再在前端筛 SUPER_ADMIN。
      if (status === 'protected') {
        const batch = await usersApi.page({
          current: 1,
          size: 100,
          keyword: appliedKeyword.trim() || undefined,
          departmentIds,
        })
        const protectedUsers = batch.records.filter((user) => user.protected)
        const start = (page - 1) * pageSize
        return {
          records: protectedUsers.slice(start, start + pageSize),
          total: protectedUsers.length,
          current: page,
          size: pageSize,
        }
      }
      const result = await usersApi.page({
        current: page,
        size: pageSize,
        keyword: appliedKeyword.trim() || undefined,
        status: statusParam,
        departmentIds,
      })
      // 「正常」筛选沿用旧交互：启用中但排除受保护账号。
      if (status === 'enabled') {
        return {
          ...result,
          records: result.records.filter((user) => !user.protected),
        }
      }
      return result
    },
  })

  const usersSeeded = withSeed(users.data?.records, SEED_USERS, {
    error: users.error,
    pending: users.isPending,
  })
  const total = usersSeeded.seeded
    ? usersSeeded.items.length
    : (users.data?.total ?? usersSeeded.items.length)
  const pageRows = usersSeeded.items
  const pageCount = Math.max(1, Math.ceil(total / pageSize) || 1)
  const currentPage = Math.min(page, pageCount)
  const pageIds = pageRows.map((row) => row.id)
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id))

  const importUsers = useMutation({
    mutationFn: (file: File) => usersApi.importCsv(file),
    onSuccess: (result) => {
      toast.success(
        t('users.importDone', {
          success: result.success,
          failed: result.failed,
          password: result.temporaryPassword
            ? t('users.importPassword', { password: result.temporaryPassword })
            : '',
        })
      )
      if (result.failed > 0 && result.errors?.length) {
        toast.error(result.errors.slice(0, 3).join('\n'))
      }
      void queryClient.invalidateQueries({ queryKey: ['users'] })
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  const exportUsers = useMutation({
    mutationFn: () => usersApi.exportCsv(),
    onSuccess: () => toast.success(t('common.success')),
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['users'] })

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      usersApi.setEnabled(id, enabled),
    onSuccess: () => {
      setSecurityUser(undefined)
      void invalidate()
      toast.success(t('common.success'))
    },
    onError: () => toast.error(t('common.error')),
  })
  const remove = useMutation({
    mutationFn: (id: string) => usersApi.remove(id),
    onSuccess: () => {
      setSecurityUser(undefined)
      void invalidate()
      toast.success(t('common.success'))
    },
    onError: () => toast.error(t('common.error')),
  })

  const formDepartments = departmentsSeeded.seeded
    ? []
    : departmentsSeeded.items
  const formPositions = positionsSeeded.seeded ? [] : positionsSeeded.items

  function runQuery() {
    setAppliedKeyword(keyword)
    setPage(1)
  }

  function resetFilters() {
    setKeyword('')
    setAppliedKeyword('')
    setStatus('all')
    setDepartmentId('')
    setPage(1)
    setSelectedIds([])
  }

  if (!authPending && !canOpen('/system/users')) return <Forbidden />

  return (
    <div className='space-y-4'>
      <PageHeader
        title={t('users.title')}
        badge={<Badge>{t('users.badge')}</Badge>}
        status={
          <Badge tone='brand'>
            {t('users.countBadge', {
              count: total.toLocaleString(),
            })}
          </Badge>
        }
        description={t('users.subtitle')}
        actions={
          <>
            <input
              ref={importRef}
              type='file'
              accept='.csv,text/csv'
              className='hidden'
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) importUsers.mutate(file)
              }}
            />
            <Button
              variant='outline'
              isLoading={importUsers.isPending}
              onClick={() => importRef.current?.click()}
            >
              <MaterialIcon name='upload_file' size={16} />
              {t('users.import')}
            </Button>
            <Button
              variant='outline'
              isLoading={exportUsers.isPending}
              onClick={() => exportUsers.mutate()}
            >
              <MaterialIcon name='download' size={16} />
              {t('users.export')}
            </Button>
            <Button onClick={() => setEditing('new')}>
              <MaterialIcon name='add' size={16} />
              {t('users.create')}
            </Button>
          </>
        }
      />

      <SurfaceCard className='space-y-3 p-4'>
        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative w-50 shrink-0'>
            <MaterialIcon
              name='search'
              size={16}
              className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground'
            />
            <Input
              className='w-full pl-8'
              value={keyword}
              placeholder={t('users.keywordPlaceholder')}
              onChange={(event) => setKeyword(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') runQuery()
              }}
            />
          </div>
          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value as StatusFilter)
              setPage(1)
            }}
          >
            <SelectTrigger className='w-50'>
              <SelectValue placeholder={t('common.status')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>{t('users.statusAll')}</SelectItem>
              <SelectItem value='enabled'>{t('users.statusNormal')}</SelectItem>
              <SelectItem value='disabled'>
                {t('users.statusDisabled')}
              </SelectItem>
              <SelectItem value='protected'>
                {t('users.statusProtected')}
              </SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={runQuery}>
            <MaterialIcon name='filter_alt' size={16} />
            {t('users.query')}
          </Button>
          <Button
            variant='outline'
            size='icon'
            className='h-9 w-9'
            onClick={resetFilters}
            aria-label={t('common.reset')}
          >
            <MaterialIcon name='restart_alt' size={16} />
          </Button>
        </div>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <p className='font-body-sm text-muted-foreground'>
            {t('users.filterResult', {
              count: total.toLocaleString(),
            })}
          </p>
          <div className='flex items-center gap-1'>
            <RefreshButton
              spinning={users.isFetching}
              label={t('common.refresh')}
              onClick={() => void users.refetch()}
            />
            <Button
              variant='ghost'
              size='icon'
              className='h-8 w-8'
              disabled
              title={t('common.unsupported')}
              aria-label={t('users.density')}
            >
              <MaterialIcon name='density_medium' size={16} />
            </Button>
            <Button
              variant='ghost'
              size='icon'
              className='h-8 w-8'
              disabled
              title={t('common.unsupported')}
              aria-label={t('users.columns')}
            >
              <MaterialIcon name='view_column' size={16} />
            </Button>
          </div>
        </div>
      </SurfaceCard>

      {usersSeeded.seeded ? (
        <div className='flex flex-wrap items-center gap-2 font-body-sm text-foreground-muted-light'>
          <DemoMark />
          <span>当前列表来自本地演示种子（接口无数据或不可用时注入）。</span>
        </div>
      ) : null}

      {Boolean(users.error) && !usersSeeded.seeded ? (
        <PageStatus
          error
          onRetry={() => void users.refetch()}
        />
      ) : (
        <SplitLayout>
          <SplitSide>
            <SurfaceCard className='flex max-h-[min(70vh,720px)] flex-col p-3 lg:sticky lg:top-4'>
            <div className='mb-2 flex items-center gap-1.5 px-1'>
              <MaterialIcon
                name='account_tree'
                size={18}
                className='text-secondary'
              />
              <span className='font-body-md-medium text-on-surface'>
                {t('users.deptTreeTitle', { defaultValue: '组织部门' })}
              </span>
            </div>
            <DepartmentOrgTree
              departments={departmentsSeeded.items}
              selectedId={departmentId}
              onSelect={(id) => {
                setDepartmentId(id)
                setPage(1)
                setSelectedIds([])
              }}
              allLabel={t('users.deptAll')}
              className='min-h-0 flex-1'
              dense
            />
            </SurfaceCard>
          </SplitSide>
          <SplitMain>
          <div className='overflow-hidden rounded-xl border border-border bg-card'>
            <ScrollTable
              minWidth={1280}
              loading={users.isPending && !usersSeeded.seeded}
              className='rounded-none border-0'
            >
              <thead>
                <tr>
                  <StickySelectTh className='w-10'>
                    <Checkbox
                      checked={allPageSelected}
                      disabled={users.isPending && !usersSeeded.seeded}
                      onCheckedChange={(value) => {
                        const checked = value === true
                        setSelectedIds((current) => {
                          if (checked) {
                            return [...new Set([...current, ...pageIds])]
                          }
                          return current.filter((id) => !pageIds.includes(id))
                        })
                      }}
                    />
                  </StickySelectTh>
                  <TableTh>{t('users.userNick')}</TableTh>
                  <TableTh>{t('users.username')}</TableTh>
                  <TableTh>{t('users.code')}</TableTh>
                  <TableTh>{t('users.phone')}</TableTh>
                  <TableTh>{t('users.department')}</TableTh>
                  <TableTh>{t('users.roles')}</TableTh>
                  <TableTh>{t('users.accountStatus')}</TableTh>
                  <TableTh>{t('users.lastLogin')}</TableTh>
                  <StickyActionTh>{t('common.actions')}</StickyActionTh>
                </tr>
              </thead>
              <tbody>
                {!(users.isPending && !usersSeeded.seeded) &&
                pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className='px-4 py-3'>
                      <EmptyPanel
                        dense
                        title={t('common.empty')}
                        description={t('common.noResult')}
                      />
                    </td>
                  </tr>
                ) : null}
                {!(users.isPending && !usersSeeded.seeded)
                  ? pageRows.map((user) => {
                  const roleCodes =
                    user.roleCodes?.length > 0
                      ? user.roleCodes
                      : (user.roleNames ?? [])
                  const checked = selectedIds.includes(user.id)
                  return (
                    <tr key={user.id} className='hover:bg-muted/40'>
                      <StickySelectTd>
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) => {
                            const next = value === true
                            setSelectedIds((current) =>
                              next
                                ? [...current, user.id]
                                : current.filter((id) => id !== user.id)
                            )
                          }}
                        />
                      </StickySelectTd>
                      <TableTd>
                        <UserIdentity
                          user={toUserIdentity(user)}
                          emptyMeta={
                            user.jobTitle ? undefined : t('users.noPositions')
                          }
                          trailing={
                            user.protected ? (
                              <MaterialIcon
                                name='verified_user'
                                size={14}
                                className='text-secondary'
                              />
                            ) : null
                          }
                        />
                      </TableTd>
                      <TableTd className='font-mono text-sm'>
                        {user.username || user.code}
                      </TableTd>
                      <TableTd className='font-code-sm'>{user.code}</TableTd>
                      <TableTd className='font-body-sm'>
                        {maskPhone(user.phone)}
                      </TableTd>
                      <TableTd>
                        {user.department || t('users.noDepartment')}
                      </TableTd>
                      <TableTd>
                        <div className='flex flex-wrap gap-1'>
                          {roleCodes.length
                            ? roleCodes.map((code) => (
                                <span
                                  key={code}
                                  className={cn(
                                    'inline-flex items-center gap-0.5 rounded border border-border px-1.5 py-0.5 font-mono text-[11px]',
                                    code === 'SUPER_ADMIN'
                                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                                      : 'bg-surface-subtle-light text-on-surface'
                                  )}
                                >
                                  {code === 'SUPER_ADMIN' ? (
                                    <MaterialIcon name='lock' size={11} />
                                  ) : null}
                                  {code}
                                </span>
                              ))
                            : t('common.dash')}
                        </div>
                      </TableTd>
                      <TableTd>
                        {user.enabled ? (
                          <span className='inline-flex items-center gap-1.5 font-body-sm text-status-success'>
                            <span className='h-1.5 w-1.5 rounded-full bg-status-success' />
                            {t('users.statusNormal')}
                          </span>
                        ) : (
                          <span className='font-body-sm text-muted-foreground line-through'>
                            {t('users.statusDisabled')}
                          </span>
                        )}
                      </TableTd>
                      <TableTd className='font-body-sm text-muted-foreground'>
                        {user.lastLoginTime
                          ? formatDateTime(user.lastLoginTime, i18n.language)
                          : t('common.dash')}
                      </TableTd>
                      <StickyActionTd>
                        <div className='flex flex-nowrap items-center gap-2 font-body-sm'>
                          <button
                            type='button'
                            className='text-secondary hover:underline'
                            onClick={() => setEditing(user)}
                          >
                            {t('users.editProfile')}
                          </button>
                          {user.protected ? (
                            <span className='text-muted-foreground'>
                              {t('users.cannotDisable')}
                            </span>
                          ) : user.enabled ? (
                            <>
                              <button
                                type='button'
                                className='text-secondary hover:underline'
                                onClick={() =>
                                  setAccessUser({ user, panel: 'roles' })
                                }
                              >
                                {t('users.assign')}
                              </button>
                              <button
                                type='button'
                                className='text-secondary hover:underline'
                                onClick={() =>
                                  setAccessUser({ user, panel: 'password' })
                                }
                              >
                                {t('users.resetPassword')}
                              </button>
                              <button
                                type='button'
                                className='text-foreground-muted-light hover:text-on-surface hover:underline'
                                onClick={() =>
                                  setSecurityUser({ user, mode: 'disable' })
                                }
                              >
                                {t('users.disable')}
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type='button'
                                className='text-secondary hover:underline'
                                onClick={() =>
                                  setSecurityUser({ user, mode: 'enable' })
                                }
                              >
                                {t('users.enableAccount')}
                              </button>
                              <button
                                type='button'
                                className='text-destructive hover:underline'
                                onClick={() =>
                                  setSecurityUser({ user, mode: 'delete' })
                                }
                              >
                                {t('users.hardDelete')}
                              </button>
                            </>
                          )}
                        </div>
                      </StickyActionTd>
                    </tr>
                  )
                })
                  : null}
              </tbody>
            </ScrollTable>
            <AppPagination
              page={currentPage}
              pageSize={pageSize}
              total={total}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setPage(1)
              }}
            />
          </div>
          </SplitMain>
        </SplitLayout>
      )}

      {editing ? (
        <UserFormDialog
          existing={editing === 'new' ? undefined : editing}
          departments={formDepartments}
          positions={formPositions}
          demoOrg={departmentsSeeded.seeded || positionsSeeded.seeded}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined)
            void invalidate()
            toast.success(t('common.success'))
          }}
        />
      ) : null}

      {accessUser ? (
        <UserAccessDialog
          user={accessUser.user}
          initialPanel={accessUser.panel}
          roles={rolesSeeded.items}
          onClose={() => setAccessUser(undefined)}
          onSaved={() => {
            setAccessUser(undefined)
            void invalidate()
          }}
        />
      ) : null}

      {securityUser ? (
        <UserSecurityDialog
          user={securityUser.user}
          initialMode={securityUser.mode}
          pending={toggle.isPending || remove.isPending}
          onClose={() => setSecurityUser(undefined)}
          onDisable={() =>
            toggle.mutate({ id: securityUser.user.id, enabled: false })
          }
          onEnable={() =>
            toggle.mutate({ id: securityUser.user.id, enabled: true })
          }
          onDelete={() => remove.mutate(securityUser.user.id)}
        />
      ) : null}
    </div>
  )
}

function maskPhone(phone?: string) {
  const value = phone?.trim() ?? ''
  if (value.length < 7) return value || '—'
  return `${value.slice(0, 3)}****${value.slice(-4)}`
}

type RoleMark = 'added' | 'active' | 'baseline' | 'unassigned' | 'protected'

function roleTokenCode(token: string, catalog: Role[]) {
  return (
    catalog.find((role) => role.code === token || role.name === token)?.code ??
    token
  )
}

function codesFromUser(user: User, catalog: Role[]) {
  const tokens = user.roleCodes?.length
    ? user.roleCodes
    : (user.roleNames ?? [])
  return [...new Set(tokens.map((token) => roleTokenCode(token, catalog)))]
}

function roleMark(role: Role, checked: boolean, original: boolean): RoleMark {
  if (role.code === 'SUPER_ADMIN') return 'protected'
  if (role.code === 'USER') return 'baseline'
  if (checked && !original) return 'added'
  if (checked) return 'active'
  return 'unassigned'
}

function roleCardClass(mark: RoleMark) {
  if (mark === 'protected') {
    return 'cursor-not-allowed border-dashed border-status-warning/60 bg-status-warning-bg-light/40'
  }
  if (mark === 'added') {
    return 'cursor-pointer border-secondary/40 bg-secondary-fixed/15 hover:bg-secondary-fixed/25'
  }
  if (mark === 'active') {
    return 'cursor-pointer border-secondary/60 bg-surface-light shadow-xs hover:bg-surface-subtle-light'
  }
  return 'cursor-pointer border-border-light bg-surface-light hover:bg-surface-subtle-light'
}

const STRENGTH_KEY: Record<PasswordStrength, string> = {
  0: 'users.strengthEmpty',
  1: 'users.strengthWeak',
  2: 'users.strengthFair',
  3: 'users.strengthGood',
  4: 'users.strengthVeryStrong',
}

function strengthBarClass(strength: PasswordStrength) {
  if (strength >= 4) return 'bg-status-success'
  if (strength === 3) return 'bg-secondary'
  if (strength === 2) return 'bg-status-warning'
  if (strength === 1) return 'bg-status-destructive'
  return 'bg-border'
}

function strengthTextClass(strength: PasswordStrength) {
  if (strength >= 4) return 'text-status-success'
  if (strength === 3) return 'text-secondary'
  if (strength === 2) return 'text-status-warning'
  return 'text-status-destructive'
}

function UserAccessDialog({
  user,
  roles,
  initialPanel,
  onClose,
  onSaved,
}: {
  user: User
  roles: Role[]
  initialPanel: 'roles' | 'password'
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const passwordPanelRef = useRef<HTMLDivElement>(null)
  const copyTimer = useRef(0)
  const originalCodes = useMemo(() => codesFromUser(user, roles), [user, roles])
  const [activePane, setActivePane] = useState<'roles' | 'password'>(
    initialPanel
  )
  const [showPassword, setShowPassword] = useState(true)
  const [passwordLink, setPasswordLink] = useState<'open' | 'collapse'>('open')
  const [selected, setSelected] = useState<string[]>(originalCodes)
  const [query, setQuery] = useState('')
  const [passwordMode, setPasswordMode] = useState<'random' | 'manual'>(
    'random'
  )
  const [password, setPassword] = useState(() => generateStrongPassword())
  const [copied, setCopied] = useState(false)
  const [forceChange, setForceChange] = useState(true)
  const [kickSessions, setKickSessions] = useState(true)

  const saveRoles = useMutation({
    mutationFn: () => {
      const roleCodes = selected.map((code) => roleTokenCode(code, roles))
      const roleNames = roleCodes.map(
        (code) => roles.find((role) => role.code === code)?.name ?? code
      )
      return usersApi.assignRoles({
        ...user,
        roleCodes,
        roleNames,
      })
    },
    onSuccess: () => {
      toast.success(t('users.rolesSaved'))
      onSaved()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  const savePassword = useMutation({
    mutationFn: () => usersApi.resetPassword(user.id, password),
    onSuccess: () => {
      toast.success(t('users.passwordResetSent'))
      onSaved()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  const visible = roles.filter((role) =>
    `${role.name} ${role.code} ${role.description}`
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  )
  const originalSet = useMemo(() => new Set(originalCodes), [originalCodes])
  const added = selected.filter((code) => !originalSet.has(code))
  const removed = originalCodes.filter((code) => !selected.includes(code))
  const strength = scorePassword(password)
  const account = user.username || user.code
  const currentRoles = originalCodes

  function toggleRole(role: Role) {
    if (role.code === 'SUPER_ADMIN') return
    setSelected((current) => {
      const has = current.includes(role.code) || current.includes(role.name)
      if (has) {
        return current.filter(
          (item) => item !== role.code && item !== role.name
        )
      }
      return [...current.filter((item) => item !== role.name), role.code]
    })
  }

  function focusPassword() {
    setShowPassword(true)
    setActivePane('password')
    window.setTimeout(() => {
      passwordPanelRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      })
    }, 40)
  }

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(password)
      setCopied(true)
      window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error(t('common.error'))
    }
  }

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-surface-dark/45 p-4 backdrop-blur-sm sm:p-6'>
      <button
        type='button'
        className='absolute inset-0'
        aria-label={t('users.closeWindow')}
        onClick={onClose}
      />
      <div className='relative flex max-h-[min(942px,92vh)] w-full max-w-235 flex-col overflow-hidden rounded-2xl border border-border-light bg-surface-light shadow-2xl md:flex-row'>
        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col overflow-hidden bg-surface-light',
            activePane === 'roles' &&
              'ring-2 ring-secondary ring-inset md:ring-0'
          )}
        >
          <div className='flex items-start justify-between border-b border-border-light/80 bg-surface-light px-6 py-5'>
            <div className='min-w-0 pr-4'>
              <div className='flex flex-wrap items-center gap-2'>
                <div className='flex size-8 items-center justify-center rounded-lg bg-secondary/10 text-secondary'>
                  <MaterialIcon name='admin_panel_settings' size={20} />
                </div>
                <h2 className='font-headline-md text-headline-md font-semibold tracking-tight text-on-surface'>
                  {t('users.accessTitle')}
                </h2>
                <span className='rounded-full border border-border-light bg-surface-subtle-light px-2 py-0.5 font-code-sm text-[11px] text-foreground-muted-light'>
                  {t('users.accessBadge')}
                </span>
              </div>
              <p className='mt-1 pl-10 font-body-sm text-body-sm leading-relaxed text-foreground-muted-light'>
                {t('users.accessDesc')}
              </p>
            </div>
            <button
              type='button'
              title={t('users.closeWindow')}
              className='rounded-lg p-1.5 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
              onClick={onClose}
            >
              <MaterialIcon name='close' size={20} />
            </button>
          </div>

          <div className='flex items-center justify-between border-b border-border-light/60 bg-surface-bright px-6 pt-3 pb-1'>
            <div className='inline-flex rounded-lg border border-border-light/50 bg-surface-subtle-light p-1 font-label-sm'>
              <button
                type='button'
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-1',
                  activePane === 'roles'
                    ? 'bg-surface-light font-body-md-medium text-on-surface shadow-xs'
                    : 'text-foreground-muted-light hover:text-on-surface'
                )}
                onClick={() => setActivePane('roles')}
              >
                <MaterialIcon
                  name='security'
                  size={16}
                  className={
                    activePane === 'roles' ? 'text-secondary' : undefined
                  }
                />
                <span>{t('users.tabRoles')}</span>
              </button>
              <button
                type='button'
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-1',
                  activePane === 'password'
                    ? 'bg-surface-light font-body-md-medium text-on-surface shadow-xs'
                    : 'text-foreground-muted-light hover:text-on-surface'
                )}
                onClick={focusPassword}
              >
                <MaterialIcon name='lock_reset' size={16} />
                <span>{t('users.tabReset')}</span>
                <span className='size-1.5 animate-pulse rounded-full bg-status-destructive' />
              </button>
            </div>
            {user.enabled ? (
              <div className='hidden items-center gap-1 font-code-sm text-[12px] text-foreground-muted-light sm:flex'>
                <span className='inline-block size-2 rounded-full bg-status-success' />
                <span>{t('users.tokenActive')}</span>
              </div>
            ) : null}
          </div>

          <div className='flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5'>
            <div className='flex items-center justify-between gap-4 rounded-xl border border-border-light bg-surface-subtle-light/80 p-3.5'>
              <div className='relative min-w-0'>
                <UserIdentity
                  size='lg'
                  user={toUserIdentity(user)}
                  emptyMeta={t('users.noDepartment')}
                  avatarClassName='size-12 text-base ring-2 ring-surface-light'
                  nameClassName='font-headline-sm text-headline-sm font-semibold'
                />
                {user.enabled ? (
                  <span
                    title={t('users.onlineStatus')}
                    className='absolute bottom-0 left-9 size-3.5 rounded-full border-2 border-surface-light bg-status-success'
                  />
                ) : null}
              </div>
              <div className='shrink-0 text-right'>
                <div className='mb-1 font-label-sm text-foreground-muted-light'>
                  {t('users.currentRoles')}
                </div>
                <div className='flex items-center justify-end gap-1'>
                  {currentRoles.length ? (
                    currentRoles.map((code) => (
                      <span
                        key={code}
                        className={cn(
                          'rounded px-2 py-0.5 font-code-sm text-[11px]',
                          code === 'USER'
                            ? 'border border-border-light bg-surface-light font-medium text-on-surface-variant'
                            : 'bg-secondary-fixed font-semibold text-on-secondary-fixed'
                        )}
                      >
                        {code}
                      </span>
                    ))
                  ) : (
                    <span className='font-label-sm text-foreground-muted-light'>
                      {t('common.dash')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className='flex flex-col gap-2'>
              <div className='flex items-center justify-between gap-2'>
                <div className='flex items-center gap-1.5 font-label-md font-medium text-on-surface'>
                  <span>{t('users.roleMatrix')}</span>
                  <span className='text-[12px] font-normal text-foreground-muted-light'>
                    {t('users.roleMatrixHint')}
                  </span>
                </div>
                <span className='font-label-sm text-foreground-muted-light'>
                  {t('users.selectedRoles', {
                    count: selected.length,
                    total: roles.length,
                  })}
                </span>
              </div>
              <div className='relative'>
                <MaterialIcon
                  name='filter_list'
                  size={18}
                  className='pointer-events-none absolute top-2.5 left-3 text-foreground-muted-light'
                />
                <Input
                  value={query}
                  placeholder={t('users.searchRoles')}
                  className='h-10 rounded-lg border-input bg-transparent pr-10 pl-9 font-body-sm focus-visible:border-brand focus-visible:ring-brand/20'
                  onChange={(event) => setQuery(event.target.value)}
                />
                <MaterialIcon
                  name='search'
                  size={18}
                  className='absolute top-2.5 right-2.5 text-foreground-muted-light'
                />
              </div>
            </div>

            <div className='flex flex-col gap-2.5'>
              {visible.length === 0 ? (
                <p className='py-6 text-center font-body-sm text-foreground-muted-light'>
                  {t('common.noResult')}
                </p>
              ) : null}
              {visible.map((role) => {
                const checked =
                  selected.includes(role.code) || selected.includes(role.name)
                const original =
                  originalSet.has(role.code) || originalSet.has(role.name)
                const mark = roleMark(role, checked, original)
                const locked = mark === 'protected'
                const permissionCount = role.permissions?.length ?? 0
                return (
                  <div
                    key={role.id}
                    role='checkbox'
                    aria-checked={checked}
                    aria-disabled={locked}
                    tabIndex={locked ? -1 : 0}
                    onClick={() => toggleRole(role)}
                    onKeyDown={(event) => {
                      if (locked) return
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        toggleRole(role)
                      }
                    }}
                    className={cn(
                      'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors',
                      roleCardClass(mark)
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      disabled={locked}
                      tabIndex={-1}
                      className='pointer-events-none mt-0.5'
                    />
                    <div className='min-w-0 flex-1'>
                      <div className='flex items-center justify-between gap-2'>
                        <div className='flex min-w-0 flex-wrap items-center gap-2'>
                          <span className='flex items-center gap-1 font-body-md-medium font-semibold text-on-surface'>
                            {role.name}
                            {locked ? (
                              <MaterialIcon
                                name='lock'
                                size={16}
                                className='text-status-warning'
                              />
                            ) : null}
                          </span>
                          <span className='rounded border border-border-light bg-surface-light px-1.5 py-0.5 font-code-sm font-medium text-on-surface-variant'>
                            {role.code}
                          </span>
                        </div>
                        <RoleMarkBadge mark={mark} />
                      </div>
                      <p className='mt-1 font-body-sm leading-snug text-on-surface-variant'>
                        {role.description || t('common.dash')}
                      </p>
                      {locked ? (
                        <div className='mt-2 flex items-center gap-1 text-[12px] text-status-warning'>
                          <MaterialIcon name='info' size={14} />
                          <span>{t('users.protectedRoleHint')}</span>
                        </div>
                      ) : (
                        <div className='mt-2 flex flex-wrap items-center gap-3 text-[12px] text-foreground-muted-light'>
                          <span className='flex items-center gap-1'>
                            <MaterialIcon name='checklist' size={14} />
                            {t('users.permissionPoints', {
                              count: permissionCount,
                            })}
                          </span>
                          {role.code === 'USER' ? (
                            <>
                              <span>•</span>
                              <span>{t('users.baselineCoverage')}</span>
                            </>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className='flex flex-col gap-2 rounded-xl border border-secondary/20 bg-surface-container-high/40 p-3.5'>
              <div className='flex items-center justify-between font-body-md-medium'>
                <div className='flex items-center gap-1.5 text-secondary'>
                  <MaterialIcon name='difference' size={18} />
                  <span>{t('users.diffTitle')}</span>
                </div>
                <span className='font-code-sm text-[12px] text-foreground-muted-light'>
                  {t('users.diffStat', {
                    added: added.length,
                    removed: removed.length,
                  })}
                </span>
              </div>
              <div className='grid grid-cols-1 gap-2 border-t border-secondary/10 pt-2 text-[13px] sm:grid-cols-2'>
                <div className='flex flex-wrap items-center gap-1.5'>
                  <span className='font-semibold text-status-success'>
                    {t('users.diffAdded')}
                  </span>
                  {added.length ? (
                    added.map((code) => (
                      <span
                        key={code}
                        className='rounded border border-border-light bg-surface-light px-1.5 py-0.5 font-code-sm font-medium text-on-surface'
                      >
                        {code}
                      </span>
                    ))
                  ) : (
                    <span className='text-foreground-muted-light italic'>
                      {t('users.diffNone')}
                    </span>
                  )}
                </div>
                <div className='flex flex-wrap items-center gap-1.5'>
                  <span className='text-foreground-muted-light'>
                    {t('users.diffRemoved')}
                  </span>
                  {removed.length ? (
                    removed.map((code) => (
                      <span
                        key={code}
                        className='rounded border border-border-light bg-surface-light px-1.5 py-0.5 font-code-sm font-medium text-on-surface'
                      >
                        {code}
                      </span>
                    ))
                  ) : (
                    <span className='text-foreground-muted-light italic'>
                      {t('users.diffNone')}
                    </span>
                  )}
                </div>
              </div>
              <div className='flex items-start gap-2 text-[12px] leading-relaxed text-foreground-muted-light'>
                <MaterialIcon
                  name='bolt'
                  size={15}
                  className='mt-0.5 shrink-0 text-status-warning'
                />
                <span>{t('users.diffNote')}</span>
              </div>
            </div>
          </div>

          <div className='flex flex-col items-stretch justify-between gap-3 border-t border-border-light bg-surface-light px-6 py-4 sm:flex-row sm:items-center'>
            <button
              type='button'
              className='flex items-center justify-center gap-1 rounded-lg px-2 py-1 font-label-md text-secondary hover:bg-secondary/10 hover:text-on-secondary-fixed-variant sm:justify-start'
              onClick={() => {
                const willShow = !showPassword
                setPasswordLink(willShow ? 'collapse' : 'open')
                if (willShow) {
                  focusPassword()
                  return
                }
                setShowPassword(false)
                setActivePane('roles')
              }}
            >
              <span>
                {passwordLink === 'collapse'
                  ? t('users.collapseResetPanel')
                  : t('users.openResetPanel')}
              </span>
              <MaterialIcon name='chevron_right' size={18} />
            </button>
            <div className='flex items-center justify-end gap-2.5'>
              <Button variant='outline' onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button
                isLoading={saveRoles.isPending}
                disabled={selected.length === 0}
                onClick={() => saveRoles.mutate()}
              >
                <MaterialIcon name='check' size={18} />
                {t('users.saveRoles')}
              </Button>
            </div>
          </div>
        </div>

        {showPassword ? (
          <div
            ref={passwordPanelRef}
            className={cn(
              'flex w-full shrink-0 flex-col border-t border-border-light bg-surface-bright md:w-87.5 md:border-t-0 md:border-l',
              activePane === 'password' && 'ring-2 ring-secondary ring-inset'
            )}
          >
            <div className='flex items-center justify-between border-b border-border-light bg-surface-light px-5 py-5'>
              <div className='flex items-center gap-2'>
                <div className='flex size-7 items-center justify-center rounded-md bg-status-destructive-bg-light text-status-destructive'>
                  <MaterialIcon name='lock_reset' size={18} />
                </div>
                <div>
                  <h3 className='font-headline-sm font-semibold text-on-surface'>
                    {t('users.resetTitle')}
                  </h3>
                  <p className='font-label-sm text-foreground-muted-light'>
                    {t('users.resetSubtitle')}
                  </p>
                </div>
              </div>
              <span className='rounded border border-status-warning/30 bg-status-warning-bg-light px-1.5 py-0.5 font-code-sm text-[11px] font-medium text-status-warning'>
                {t('users.sensitiveOp')}
              </span>
            </div>

            <div className='flex flex-1 flex-col gap-4 overflow-y-auto p-5'>
              <div className='flex flex-col gap-2'>
                <span className='font-label-sm text-foreground-muted-light'>
                  {t('users.targetAccount')}
                </span>
                <div className='flex items-center justify-between rounded-lg border border-border-light bg-surface-subtle-light px-3 py-2 font-code-sm text-on-surface'>
                  <span className='font-semibold'>{account}</span>
                  <MaterialIcon
                    name='lock'
                    size={16}
                    className='text-foreground-muted-light'
                  />
                </div>
              </div>

              <div className='flex flex-col gap-2'>
                <span className='font-label-sm font-medium text-on-surface'>
                  {t('users.resetMethod')}
                </span>
                <RadioGroup
                  value={passwordMode}
                  onValueChange={(value) =>
                    setPasswordMode(value as 'random' | 'manual')
                  }
                  className='gap-2'
                >
                  <label
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5',
                      passwordMode === 'random'
                        ? 'border-secondary/40 bg-secondary-fixed/15'
                        : 'border-border-light bg-surface-light hover:bg-surface-subtle-light'
                    )}
                  >
                    <RadioGroupItem value='random' />
                    <span>
                      <span className='block font-body-md-medium text-on-surface'>
                        {t('users.randomPassword')}
                      </span>
                      <span className='block text-[12px] text-foreground-muted-light'>
                        {t('users.randomPasswordHint')}
                      </span>
                    </span>
                  </label>
                  <label
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5',
                      passwordMode === 'manual'
                        ? 'border-secondary/40 bg-secondary-fixed/15'
                        : 'border-border-light bg-surface-light hover:bg-surface-subtle-light'
                    )}
                  >
                    <RadioGroupItem value='manual' />
                    <span>
                      <span className='block font-body-md-medium text-on-surface'>
                        {t('users.manualPasswordTitle')}
                      </span>
                      <span className='block text-[12px] text-foreground-muted-light'>
                        {t('users.manualPasswordHint')}
                      </span>
                    </span>
                  </label>
                </RadioGroup>
              </div>

              <div className='flex flex-col gap-2'>
                <div className='flex items-center justify-between'>
                  <span className='font-label-sm text-foreground-muted-light'>
                    {passwordMode === 'random'
                      ? t('users.generatedPassword')
                      : t('users.manualPasswordField')}
                  </span>
                  {passwordMode === 'random' ? (
                    <button
                      type='button'
                      className='flex items-center gap-1 font-label-sm text-[12px] text-secondary hover:underline'
                      onClick={() => {
                        setPassword(generateStrongPassword())
                        setCopied(false)
                      }}
                    >
                      <MaterialIcon name='refresh' size={14} />
                      <span>{t('users.regeneratePassword')}</span>
                    </button>
                  ) : null}
                </div>
                <div className='relative flex items-center'>
                  <Input
                    value={password}
                    readOnly={passwordMode === 'random'}
                    maxLength={128}
                    autoComplete='new-password'
                    onChange={(event) => setPassword(event.target.value)}
                    className='h-10 rounded-lg border-input bg-transparent pr-20 font-code-sm font-semibold tracking-wider text-on-surface'
                  />
                  <button
                    type='button'
                    className={cn(
                      'absolute right-1 flex items-center gap-1 rounded px-2.5 py-1 font-label-sm text-[12px] transition-colors',
                      copied
                        ? 'bg-status-success-bg-light text-status-success'
                        : 'bg-surface-subtle-light text-foreground-muted-light hover:bg-secondary-fixed hover:text-on-secondary-fixed'
                    )}
                    onClick={() => void copyPassword()}
                  >
                    <MaterialIcon name='content_copy' size={14} />
                    <span>
                      {copied
                        ? t('users.copiedPassword')
                        : t('users.copyPassword')}
                    </span>
                  </button>
                </div>
                <div className='flex flex-col gap-1.5 rounded-lg border border-border-light/70 bg-surface-subtle-light p-2.5'>
                  <div className='flex items-center justify-between text-[12px]'>
                    <span className='text-foreground-muted-light'>
                      {t('users.strengthLabel')}
                    </span>
                    <span
                      className={cn(
                        'flex items-center gap-1 font-semibold',
                        strengthTextClass(strength)
                      )}
                    >
                      {strength >= 4 ? (
                        <MaterialIcon name='verified' size={14} />
                      ) : null}
                      {t(STRENGTH_KEY[strength])}
                    </span>
                  </div>
                  <div className='grid grid-cols-4 gap-1.5'>
                    {[1, 2, 3, 4].map((level) => (
                      <span
                        key={level}
                        className={cn(
                          'h-1.5 rounded-full',
                          strength >= level
                            ? strengthBarClass(strength)
                            : 'bg-border'
                        )}
                      />
                    ))}
                  </div>
                  <p className='text-[11px] leading-tight text-foreground-muted-light'>
                    {strength >= 4
                      ? t('users.strengthEntropy')
                      : t('users.strengthShort')}
                  </p>
                </div>
              </div>

              <div className='flex flex-col gap-2 border-t border-border-light pt-1'>
                <span className='font-label-sm font-medium text-on-surface'>
                  {t('users.policyTitle')}
                </span>
                <label className='flex cursor-pointer items-start gap-2.5'>
                  <Checkbox
                    checked={forceChange}
                    className='mt-0.5'
                    onCheckedChange={(value) => setForceChange(value === true)}
                  />
                  <span className='leading-tight'>
                    <span className='text-[12.5px] font-medium text-on-surface'>
                      {t('users.forceChangePassword')}
                    </span>
                    <span className='mt-0.5 block text-[11.5px] text-foreground-muted-light'>
                      {t('users.forceChangeHint')}
                    </span>
                  </span>
                </label>
                <label className='flex cursor-pointer items-start gap-2.5'>
                  <Checkbox
                    checked={kickSessions}
                    className='mt-0.5'
                    onCheckedChange={(value) => setKickSessions(value === true)}
                  />
                  <span className='leading-tight'>
                    <span className='text-[12.5px] font-medium text-on-surface'>
                      {t('users.kickSessions')}
                    </span>
                    <span className='mt-0.5 block text-[11.5px] text-foreground-muted-light'>
                      {t('users.kickSessionsHint')}
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <div className='border-t border-border-light bg-surface-light p-4'>
              <Button
                variant='destructive'
                className='h-auto w-full py-2.5 font-semibold'
                isLoading={savePassword.isPending}
                disabled={!isPasswordAcceptable(password)}
                onClick={() => savePassword.mutate()}
              >
                <MaterialIcon name='send' size={18} />
                {t('users.resetAndNotify')}
              </Button>
              <p className='mt-2 text-center font-label-sm text-[11px] text-foreground-muted-light'>
                {t('users.resetFootnote')}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function RoleMarkBadge({ mark }: { mark: RoleMark }) {
  const { t } = useTranslation()
  if (mark === 'added') {
    return (
      <span className='inline-flex shrink-0 items-center gap-1 rounded border border-status-info/20 bg-status-info-bg-light px-2 py-0.5 font-label-sm text-[11px] text-status-info'>
        <span className='size-1 rounded-full bg-status-info' />
        {t('users.roleAdded')}
      </span>
    )
  }
  if (mark === 'active') {
    return (
      <span className='inline-flex shrink-0 items-center gap-1 rounded border border-status-success/20 bg-status-success-bg-light px-2 py-0.5 font-label-sm text-[11px] text-status-success'>
        <MaterialIcon name='check_circle' size={13} />
        {t('users.roleActive')}
      </span>
    )
  }
  if (mark === 'baseline') {
    return (
      <span className='inline-flex shrink-0 items-center rounded border border-border-light bg-surface-subtle-light px-2 py-0.5 font-label-sm text-[11px] text-foreground-muted-light'>
        {t('users.roleBaseline')}
      </span>
    )
  }
  if (mark === 'protected') {
    return (
      <span className='inline-flex shrink-0 items-center gap-1 rounded border border-status-warning/40 bg-status-warning-bg-light px-2 py-0.5 font-label-sm text-[11px] font-medium text-status-warning'>
        <MaterialIcon name='security' size={12} />
        {t('users.protectedRole')}
      </span>
    )
  }
  return (
    <span className='inline-flex shrink-0 items-center rounded bg-surface-subtle-light px-2 py-0.5 font-label-sm text-[11px] text-foreground-muted-light'>
      {t('users.roleUnassigned')}
    </span>
  )
}
