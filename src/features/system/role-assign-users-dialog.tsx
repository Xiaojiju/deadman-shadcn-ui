import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import type { Role, User } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  departmentsApi,
  profileApi,
  rolesApi,
  usersApi,
  type PermissionGroup,
} from '@/api/system'
import { SEED_USERS } from '@/lib/demo-seed'
import { withSeed } from '@/lib/seeded-list'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import {
  UserIdentity,
  toUserIdentity,
} from '@/components/business/user-identity'

function catalogTotal(groups: PermissionGroup[]) {
  return groups.reduce((sum, group) => sum + group.permissions.length, 0)
}

function grantedCount(role: Role, groups: PermissionGroup[]) {
  const all = groups.flatMap((group) =>
    group.permissions.map((item) => item.code)
  )
  if ((role.permissions ?? []).includes('*')) return all.length
  const set = new Set(role.permissions ?? [])
  return all.filter((code) => set.has(code)).length
}

export function RoleAssignUsersDialog({
  role,
  onClose,
  onSaved,
}: {
  role: Role
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const users = useQuery({ queryKey: ['users'], queryFn: usersApi.list })
  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: departmentsApi.list,
  })
  const catalog = useQuery({
    queryKey: ['permission-catalog'],
    queryFn: rolesApi.permissions,
  })
  const assigned = useQuery({
    queryKey: ['role-users', role.id],
    queryFn: () => rolesApi.listUsers(role.id),
  })
  const profile = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.get(),
    staleTime: 60_000,
  })

  const usersSeeded = withSeed(users.data, SEED_USERS, {
    error: users.error,
    pending: users.isPending,
  })

  const assignedIds = useMemo(
    () => new Set((assigned.data ?? []).map((row) => row.userId)),
    [assigned.data]
  )

  const [keyword, setKeyword] = useState('')
  const [deptFilter, setDeptFilter] = useState('__all__')
  const [checkedLeft, setCheckedLeft] = useState<string[]>([])
  const [pendingIds, setPendingIds] = useState<string[]>([])
  const [notify, setNotify] = useState(true)
  const [writeAudit, setWriteAudit] = useState(true)

  useEffect(() => {
    setPendingIds([])
    setCheckedLeft([])
    setKeyword('')
    setDeptFilter('__all__')
  }, [role.id])

  const pool = useMemo(() => {
    const pending = new Set(pendingIds)
    return usersSeeded.items.filter(
      (user) => !assignedIds.has(user.id) && !pending.has(user.id)
    )
  }, [assignedIds, pendingIds, usersSeeded.items])

  const filteredPool = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return pool.filter((user) => {
      if (
        deptFilter !== '__all__' &&
        user.departmentId !== deptFilter &&
        user.department !== deptFilter
      ) {
        return false
      }
      if (!q) return true
      const blob = [
        user.name,
        user.username,
        user.code,
        user.phone,
        user.department,
        user.jobTitle,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return blob.includes(q)
    })
  }, [deptFilter, keyword, pool])

  const pendingUsers = useMemo(() => {
    const byId = new Map(usersSeeded.items.map((user) => [user.id, user]))
    return pendingIds
      .map((id) => byId.get(id))
      .filter((user): user is User => Boolean(user))
  }, [pendingIds, usersSeeded.items])

  function pushSelected() {
    if (checkedLeft.length === 0) return
    setPendingIds((current) => [
      ...current,
      ...checkedLeft.filter((id) => !current.includes(id)),
    ])
    setCheckedLeft([])
  }

  function pullSelected(ids: string[]) {
    if (ids.length === 0) return
    setPendingIds((current) => current.filter((id) => !ids.includes(id)))
  }

  const save = useMutation({
    mutationFn: () =>
      rolesApi.addUsers(role.id, {
        userIds: pendingIds,
        notify,
        writeAudit,
      }),
    onSuccess: () => {
      toast.success(t('roles.assignSaved', { count: pendingIds.length }))
      onSaved()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  const groups = catalog.data ?? []
  const permTotal = catalogTotal(groups)
  const permGranted = grantedCount(role, groups)
  const memberCount = assigned.data?.length ?? role.members
  const operatorName =
    profile.data?.nickname ||
    profile.data?.username ||
    t('roles.assignOperatorFallback')
  const operatorCode =
    profile.data?.roleCodes?.[0] ||
    profile.data?.username ||
    'ADMIN'

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-space-lg backdrop-blur-sm'>
      <button
        type='button'
        className='absolute inset-0'
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='role-assign-title'
        className='relative flex max-h-[90vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-xl bg-surface-container-lowest shadow-2xl'
      >
        <div className='flex shrink-0 items-start justify-between px-space-lg py-space-md'>
          <div className='flex flex-col gap-space-xs'>
            <div className='flex items-center gap-space-sm'>
              <span className='size-2 rounded-full bg-secondary' />
              <h2
                id='role-assign-title'
                className='font-headline-md text-headline-md text-on-surface'
              >
                {t('roles.assignTitle')}
              </h2>
            </div>
            <p className='font-body-sm text-body-sm text-foreground-muted-light'>
              {t('roles.assignSubtitleBefore')}
              <span className='font-body-md-medium text-on-surface'>
                {role.name} ({role.code})
              </span>
              {t('roles.assignSubtitleAfter')}
            </p>
          </div>
          <button
            type='button'
            aria-label={t('common.close')}
            className='rounded-lg p-space-xs text-foreground-muted-light transition-colors hover:bg-surface-subtle-light hover:text-on-surface'
            onClick={onClose}
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='flex flex-1 flex-col gap-space-md overflow-y-auto px-space-lg pb-space-md'>
          <div className='flex flex-col gap-space-sm rounded-xl bg-status-info-bg-light p-space-md dark:bg-status-info-bg-dark/40'>
            <div className='flex flex-wrap items-center justify-between gap-space-md'>
              <div className='flex items-center gap-space-md'>
                <div className='flex items-center gap-space-xs'>
                  <MaterialIcon
                    name='verified_user'
                    size={18}
                    filled
                    className='text-secondary'
                  />
                  <span className='font-body-md-medium text-body-md-medium text-on-surface'>
                    {role.name}
                  </span>
                </div>
                <span className='rounded bg-surface-container-lowest px-2 py-0.5 font-code-sm text-code-sm text-secondary'>
                  {role.code}
                </span>
              </div>
              <div className='flex items-center gap-space-lg'>
                <div className='flex items-center gap-space-xs font-body-sm text-body-sm'>
                  <span className='text-foreground-muted-light'>
                    {t('roles.assignLinked')}
                  </span>
                  <span className='font-body-md-medium text-on-surface'>
                    {t('roles.memberCount', { count: memberCount })}
                  </span>
                </div>
                <div className='flex items-center gap-space-xs font-body-sm text-body-sm'>
                  <span className='text-foreground-muted-light'>
                    {t('roles.assignPerms')}
                  </span>
                  <span className='font-body-md-medium text-secondary'>
                    {t('roles.authorizedShort', {
                      selected: permGranted,
                      total: permTotal,
                    })}
                  </span>
                </div>
              </div>
            </div>
            <div className='flex items-center gap-space-xs font-body-sm text-body-sm text-on-secondary-fixed-variant'>
              <MaterialIcon name='info' size={16} className='shrink-0' />
              <span>{t('roles.assignScopeHint')}</span>
            </div>
          </div>

          <div className='grid min-h-[380px] grid-cols-1 items-stretch gap-space-sm lg:grid-cols-[1fr_56px_1fr]'>
            <div className='flex min-w-0 flex-col gap-space-sm rounded-xl bg-surface-muted-light p-space-md'>
              <div className='flex items-center justify-between'>
                <div className='flex items-center gap-space-xs'>
                  <span className='font-body-md-medium text-body-md-medium text-on-surface'>
                    {t('roles.assignPool')}
                  </span>
                  <span className='rounded-full bg-surface-container-lowest px-2 py-0.5 font-label-sm text-label-sm text-foreground-muted-light'>
                    ({filteredPool.length})
                  </span>
                </div>
                <span className='font-label-sm text-label-sm text-foreground-muted-light'>
                  {t('roles.assignPoolHint')}
                </span>
              </div>
              <div className='grid grid-cols-1 gap-space-xs sm:grid-cols-[1fr_148px]'>
                <div className='relative flex items-center'>
                  <MaterialIcon
                    name='search'
                    size={16}
                    className='pointer-events-none absolute left-2.5 text-foreground-muted-light'
                  />
                  <Input
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                    placeholder={t('roles.assignSearchPlaceholder')}
                    className='h-9 border-0 bg-surface-container-lowest pl-8 font-body-sm text-body-sm shadow-none focus-visible:ring-2 focus-visible:ring-secondary/20'
                  />
                </div>
                <div className='relative flex items-center'>
                  <select
                    className='h-9 w-full cursor-pointer appearance-none rounded-lg bg-surface-container-lowest pl-2.5 pr-7 font-body-sm text-body-sm text-on-surface outline-none focus:ring-2 focus:ring-secondary/20'
                    value={deptFilter}
                    onChange={(event) => setDeptFilter(event.target.value)}
                  >
                    <option value='__all__'>{t('roles.assignDeptAll')}</option>
                    {(departments.data ?? []).map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                  <MaterialIcon
                    name='expand_more'
                    size={16}
                    className='pointer-events-none absolute right-2 text-foreground-muted-light'
                  />
                </div>
              </div>
              {usersSeeded.seeded ? (
                <div className='flex items-center gap-2 font-label-sm text-foreground-muted-light'>
                  <DemoMark />
                  <span>{t('roles.assignDemoUsers')}</span>
                </div>
              ) : null}
              <div className='flex max-h-[290px] flex-1 flex-col gap-space-xs overflow-y-auto pr-1'>
                {users.isPending && !usersSeeded.seeded ? (
                  <p className='px-2 py-4 font-body-sm text-foreground-muted-light'>
                    {t('common.loading')}
                  </p>
                ) : filteredPool.length === 0 ? (
                  <EmptyPanel
                    dense
                    title={t('common.empty')}
                    description={t('common.noResult')}
                  />
                ) : (
                  filteredPool.map((user) => {
                    const checked = checkedLeft.includes(user.id)
                    return (
                      <label
                        key={user.id}
                        className='flex cursor-pointer items-center gap-space-sm rounded-lg bg-surface-container-lowest p-space-sm shadow-xs transition-colors hover:bg-surface-container-low'
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) =>
                            setCheckedLeft((current) =>
                              value === true
                                ? [...current, user.id]
                                : current.filter((id) => id !== user.id)
                            )
                          }
                          className='shrink-0'
                        />
                        <UserIdentity
                          size='lg'
                          user={toUserIdentity(user)}
                          emptyMeta={t('roles.assignNoMeta')}
                          className='flex-1'
                        />
                      </label>
                    )
                  })
                )}
              </div>
            </div>

            <div className='flex items-center justify-center gap-space-sm py-space-sm lg:flex-col'>
              <button
                type='button'
                aria-label={t('roles.assignPush')}
                title={t('roles.assignPush')}
                className='flex size-9 items-center justify-center rounded-lg bg-secondary text-on-secondary shadow-xs transition-all hover:opacity-90 active:scale-95'
                onClick={pushSelected}
              >
                <MaterialIcon name='chevron_right' size={20} />
              </button>
              <button
                type='button'
                aria-label={t('roles.assignPull')}
                title={t('roles.assignPull')}
                className='flex size-9 items-center justify-center rounded-lg bg-surface-subtle-light text-on-surface-variant transition-all hover:bg-surface-container hover:text-on-surface active:scale-95'
                onClick={() => pullSelected(pendingIds)}
              >
                <MaterialIcon name='chevron_left' size={20} />
              </button>
            </div>

            <div className='flex min-w-0 flex-col gap-space-sm rounded-xl bg-surface-muted-light p-space-md'>
              <div className='flex items-center justify-between'>
                <div className='flex items-center gap-space-xs'>
                  <span className='font-body-md-medium text-body-md-medium text-on-surface'>
                    {t('roles.assignPending')}
                  </span>
                  <span className='rounded-full bg-secondary-fixed px-2 py-0.5 font-label-sm text-label-sm text-on-secondary-fixed'>
                    {t('roles.assignSelectedCount', {
                      count: pendingUsers.length,
                    })}
                  </span>
                </div>
                <button
                  type='button'
                  className='inline-flex items-center gap-1 font-label-sm text-label-sm text-foreground-muted-light transition-colors hover:text-status-destructive'
                  onClick={() => setPendingIds([])}
                >
                  <MaterialIcon name='delete_sweep' size={15} />
                  <span>{t('roles.assignClear')}</span>
                </button>
              </div>
              <div className='flex max-h-[336px] flex-1 flex-col gap-space-xs overflow-y-auto pr-1'>
                {pendingUsers.length === 0 ? (
                  <EmptyPanel
                    dense
                    title={t('common.empty')}
                    description={t('roles.assignEmptyPending')}
                  />
                ) : (
                  pendingUsers.map((user) => (
                    <div
                      key={user.id}
                      className='flex items-center gap-space-sm rounded-lg bg-surface-container-lowest p-space-sm shadow-xs'
                    >
                      <UserIdentity
                        size='lg'
                        user={toUserIdentity(user)}
                        emptyMeta={t('roles.assignNoMeta')}
                        className='flex-1'
                        trailing={
                          <span className='shrink-0 rounded bg-status-success-bg-light px-1.5 py-0.5 font-label-sm text-label-sm text-status-success'>
                            {t('roles.assignNewTag')}
                          </span>
                        }
                      />
                      <button
                        type='button'
                        aria-label={t('roles.assignRemoveOne', {
                          name: user.name || user.username,
                        })}
                        className='rounded-md p-1 text-foreground-muted-light transition-colors hover:bg-status-destructive-bg-light hover:text-status-destructive'
                        onClick={() => pullSelected([user.id])}
                      >
                        <MaterialIcon name='close' size={18} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className='flex flex-col justify-between gap-space-md rounded-xl bg-surface-muted-light p-space-md sm:flex-row sm:items-center'>
            <label className='flex cursor-pointer items-center gap-space-sm'>
              <Checkbox
                checked={notify}
                onCheckedChange={(value) => setNotify(value === true)}
              />
              <span className='font-body-sm text-body-sm text-on-surface'>
                {t('roles.assignNotify')}
              </span>
            </label>
            <label className='flex cursor-pointer items-center gap-space-sm'>
              <Checkbox
                checked={writeAudit}
                onCheckedChange={(value) => setWriteAudit(value === true)}
              />
              <span className='font-body-sm text-body-sm text-on-surface'>
                {t('roles.assignAudit')}
              </span>
            </label>
          </div>
        </div>

        <div className='flex shrink-0 flex-wrap items-center justify-between gap-space-md bg-surface-muted-light px-space-lg py-space-md'>
          <div className='flex items-center gap-space-xs font-body-sm text-body-sm text-foreground-muted-light'>
            <MaterialIcon name='admin_panel_settings' size={16} />
            <span>{t('roles.assignOperatorLabel')}</span>
            <span className='font-body-md-medium text-on-surface'>
              {operatorName} ({operatorCode})
            </span>
          </div>
          <div className='flex items-center gap-space-sm'>
            <Button
              type='button'
              variant='outline'
              className='h-auto rounded-lg border-0 bg-surface-container-lowest px-space-md py-space-sm font-body-md-medium text-body-md-medium text-on-surface shadow-xs hover:bg-surface-subtle-light'
              onClick={onClose}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type='button'
              className='h-auto rounded-lg bg-primary px-space-md py-space-sm font-body-md-medium text-body-md-medium text-on-primary shadow-none hover:opacity-90 active:scale-[0.99]'
              disabled={pendingIds.length === 0 || save.isPending}
              isLoading={save.isPending}
              onClick={() => save.mutate()}
            >
              <MaterialIcon name='check_circle' size={18} />
              {t('roles.assignConfirm', { count: pendingIds.length })}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

