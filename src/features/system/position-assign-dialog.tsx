import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import type { Position, User } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  profileApi,
  departmentsApi,
  positionsApi,
  usersApi,
} from '@/api/system'
import { SEED_USERS } from '@/lib/demo-seed'
import { withSeed } from '@/lib/seeded-list'
import { cn, parseApiDateTime } from '@/lib/utils'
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
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { UserIdentity } from '@/components/business/user-identity'
import { toUserIdentity } from '@/components/business/user-identity-data'

type DutyType = 'PRIMARY' | 'SECONDARY'

type SelectedRow = {
  userId: string
  dutyType: DutyType
  /** null = 即刻生效 */
  effectiveAt: string | null
  existing: boolean
  assignedAt?: string | null
  snapshot?: {
    userCode?: string
    nickname?: string
    avatarUrl?: string
    departmentName?: string
    jobTitle?: string
  }
}

function nextMondayIso() {
  const date = new Date()
  const day = date.getDay()
  const add = day === 0 ? 1 : day === 1 ? 7 : 8 - day
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() + add)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function daysSince(iso?: string | null) {
  if (!iso) return 0
  const start = parseApiDateTime(iso)?.getTime() ?? Number.NaN
  if (Number.isNaN(start)) return 0
  return Math.max(0, Math.floor((Date.now() - start) / 86_400_000))
}

function gradeLabel(
  grade: string | null | undefined,
  t: (key: string, opts?: Record<string, string>) => string
) {
  if (!grade) return t('positions.gradeNone')
  const letter = grade.charAt(0).toUpperCase()
  const key =
    letter === 'M'
      ? 'positions.gradeM'
      : letter === 'O'
        ? 'positions.gradeO'
        : letter === 'S'
          ? 'positions.gradeS'
          : 'positions.gradeP'
  return t(key, { grade })
}

export function PositionAssignDialog({
  position,
  onClose,
  onSaved,
}: {
  position: Position
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const users = useQuery({ queryKey: ['users'], queryFn: usersApi.list })
  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: departmentsApi.list,
  })
  const profile = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.get(),
    staleTime: 60_000,
  })
  const assigned = useQuery({
    queryKey: ['position-users', position.id],
    queryFn: () => positionsApi.listAssignments(position.id),
  })
  const usersSeeded = withSeed(users.data, SEED_USERS, {
    error: users.error,
    pending: users.isPending,
  })

  const [keyword, setKeyword] = useState('')
  const [deptFilter, setDeptFilter] = useState<string>('__all__')
  const [checkedLeft, setCheckedLeft] = useState<string[]>([])
  const [checkedRight, setCheckedRight] = useState<string[]>([])
  const [selected, setSelected] = useState<SelectedRow[]>()
  const [notify, setNotify] = useState(true)
  const [writeAudit, setWriteAudit] = useState(true)

  const baseline = useMemo<SelectedRow[]>(() => {
    const list = assigned.data ?? []
    const byId = new Map(usersSeeded.items.map((user) => [user.id, user]))
    return list.map((item) => {
      const user = byId.get(item.userId)
      return {
        userId: item.userId,
        dutyType: item.dutyType === 'SECONDARY' ? 'SECONDARY' : 'PRIMARY',
        effectiveAt: item.effectiveAt ?? null,
        existing: true,
        assignedAt: item.assignedAt,
        snapshot: {
          userCode: item.userCode ?? user?.code,
          nickname: item.nickname ?? user?.name ?? user?.username,
          avatarUrl: user?.avatarUrl,
          departmentName: item.departmentName ?? user?.department,
          jobTitle: user?.jobTitle,
        },
      }
    })
  }, [assigned.data, usersSeeded.items])

  const rows = selected ?? baseline
  const originalIds = useMemo(
    () => new Set((assigned.data ?? []).map((item) => item.userId)),
    [assigned.data]
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const capacity =
    position.capacity && position.capacity > 0 ? position.capacity : null
  const selectedCount = rows.length
  const ratio =
    capacity != null && capacity > 0
      ? Math.min(100, (selectedCount / capacity) * 100)
      : 0
  const remaining =
    capacity != null ? Math.max(0, capacity - selectedCount) : null
  const quotaOk = capacity == null || selectedCount <= capacity
  const addedCount = rows.filter((row) => !originalIds.has(row.userId)).length
  const originalCount = rows.filter((row) => originalIds.has(row.userId)).length

  const available = useMemo(() => {
    const taken = new Set(rows.map((row) => row.userId))
    const q = keyword.trim().toLowerCase()
    return usersSeeded.items.filter((user) => {
      if (taken.has(user.id)) return false
      if (deptFilter !== '__all__') {
        const ids = user.departmentIds?.length
          ? user.departmentIds
          : user.departmentId
            ? [user.departmentId]
            : []
        if (!ids.includes(deptFilter)) return false
      }
      if (!q) return true
      const hay = [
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
      return hay.includes(q)
    })
  }, [usersSeeded.items, rows, keyword, deptFilter])

  const allFilteredChecked =
    available.length > 0 &&
    available.every((user) => checkedLeft.includes(user.id))

  function resolveUser(userId: string): User | undefined {
    return usersSeeded.items.find((user) => user.id === userId)
  }

  function addUsers(ids: string[]) {
    if (ids.length === 0) return
    setSelected((current) => {
      const base = current ?? baseline
      const exist = new Set(base.map((row) => row.userId))
      const next = [...base]
      for (const id of ids) {
        if (exist.has(id)) continue
        const user = resolveUser(id)
        next.push({
          userId: id,
          dutyType: 'PRIMARY',
          effectiveAt: null,
          existing: originalIds.has(id),
          assignedAt: originalIds.has(id)
            ? baseline.find((row) => row.userId === id)?.assignedAt
            : null,
          snapshot: {
            userCode: user?.code,
            nickname: user?.name || user?.username,
            avatarUrl: user?.avatarUrl,
            departmentName: user?.department,
            jobTitle: user?.jobTitle,
          },
        })
      }
      return next
    })
    setCheckedLeft((idsNow) => idsNow.filter((id) => !ids.includes(id)))
  }

  function removeUsers(ids: string[]) {
    if (ids.length === 0) return
    setSelected((current) =>
      (current ?? baseline).filter((row) => !ids.includes(row.userId))
    )
    setCheckedRight((current) => current.filter((id) => !ids.includes(id)))
  }

  function setDuty(userId: string, dutyType: DutyType) {
    setSelected((current) =>
      (current ?? baseline).map((row) =>
        row.userId === userId
          ? {
              ...row,
              dutyType,
              effectiveAt:
                dutyType === 'SECONDARY' && row.effectiveAt == null
                  ? nextMondayIso()
                  : dutyType === 'PRIMARY'
                    ? null
                    : row.effectiveAt,
            }
          : row
      )
    )
  }

  function setAllPrimary() {
    setSelected((current) =>
      (current ?? baseline).map((row) => ({
        ...row,
        dutyType: 'PRIMARY' as const,
        effectiveAt: null,
      }))
    )
  }

  const save = useMutation({
    mutationFn: () =>
      positionsApi.setAssignments(position.id, {
        assignments: rows.map((row) => ({
          userId: row.userId,
          dutyType: row.dutyType,
          effectiveAt: row.effectiveAt,
        })),
        notify,
        writeAudit,
      }),
    onSuccess: onSaved,
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  const operator =
    profile.data?.roleCodes?.[0] ||
    profile.data?.nickname ||
    profile.data?.username ||
    t('positions.assignOperatorFallback')

  const deptPath =
    position.scope === 'global'
      ? t('positions.deptUnlimited')
      : position.department || t('positions.scopeDeptBadge')

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-3 backdrop-blur-sm sm:p-5'>
      <button
        type='button'
        className='absolute inset-0'
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='position-assign-title'
        className='relative z-10 my-auto flex max-h-235.5 w-full max-w-240 flex-col overflow-hidden rounded-xl bg-surface-container-lowest shadow-xl'
      >
        <div className='flex items-start justify-between px-space-lg py-space-md'>
          <div className='min-w-0 space-y-0.5'>
            <div className='flex items-center gap-space-sm'>
              <MaterialIcon
                name='person_add'
                size={20}
                filled
                className='text-secondary'
              />
              <h2
                id='position-assign-title'
                className='font-headline-md tracking-tight text-on-surface'
              >
                {t('positions.assignTitle')}
              </h2>
            </div>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('positions.assignSubtitleBefore')}
              <span className='font-body-md-medium text-on-surface'>
                {position.name}
              </span>
              {' - '}
              <span className='font-code-sm text-secondary'>
                {position.code}
              </span>
              {t('positions.assignSubtitleAfter')}
            </p>
          </div>
          <button
            type='button'
            className='rounded-lg p-1 text-foreground-muted-light transition-colors hover:bg-surface-subtle-light hover:text-on-surface'
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='mx-space-lg mb-space-sm flex flex-col justify-between gap-space-sm rounded-lg bg-surface-container-low p-space-sm md:flex-row md:items-center'>
          <div className='flex flex-wrap items-center gap-x-space-md gap-y-1'>
            <div className='flex items-center gap-1.5 font-label-sm text-foreground-muted-light'>
              <MaterialIcon name='domain' size={16} />
              <span>{t('positions.assignDept')}</span>
              <span className='font-body-md-medium text-on-surface'>
                {deptPath}
              </span>
              {position.scope === 'global' ? (
                <span className='rounded bg-secondary-fixed px-1.5 py-0.5 font-label-sm text-[11px] font-semibold text-on-secondary-fixed'>
                  {t('positions.assignGlobalTag')}
                </span>
              ) : null}
            </div>
            <div className='hidden h-3 w-px bg-outline-variant/60 md:block' />
            <div className='flex items-center gap-1.5 font-label-sm text-foreground-muted-light'>
              <MaterialIcon name='military_tech' size={16} />
              <span>{t('positions.assignGrade')}</span>
              <span className='font-body-md-medium text-on-surface'>
                {gradeLabel(position.grade, t)}
              </span>
            </div>
          </div>
          <div className='flex min-w-60 items-center gap-3'>
            <div className='flex-1 space-y-1'>
              <div className='flex items-center justify-between font-label-sm'>
                <span className='text-foreground-muted-light'>
                  {capacity != null
                    ? t('positions.assignQuotaRatio', {
                        ratio: ratio.toFixed(1),
                      })
                    : t('positions.assignQuotaOpen')}
                </span>
                <span className='font-code-sm font-semibold text-on-surface'>
                  {capacity != null
                    ? t('positions.assignQuotaCount', {
                        selected: selectedCount,
                        capacity,
                      })
                    : t('positions.assignQuotaSelected', {
                        count: selectedCount,
                      })}
                </span>
              </div>
              <div className='h-1.5 w-full overflow-hidden rounded-full bg-surface-variant'>
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-300',
                    quotaOk ? 'bg-secondary' : 'bg-status-destructive'
                  )}
                  style={{
                    width: `${capacity != null ? Math.min(100, ratio) : 0}%`,
                  }}
                />
              </div>
            </div>
            {remaining != null ? (
              <span className='rounded bg-status-warning-bg-light px-2 py-0.5 font-label-sm font-semibold whitespace-nowrap text-status-warning dark:bg-status-warning-bg-dark'>
                {t('positions.assignRemaining', { count: remaining })}
              </span>
            ) : null}
          </div>
        </div>

        <div className='mx-space-lg mb-space-sm flex items-center gap-2 rounded-lg bg-status-info-bg-light px-space-sm py-1.5 font-label-sm text-status-info dark:bg-status-info-bg-dark/40'>
          <MaterialIcon name='info' size={16} filled className='shrink-0' />
          <span className='truncate'>{t('positions.assignAuthTip')}</span>
        </div>

        <div className='flex min-h-0 flex-1 flex-col items-stretch gap-space-sm px-space-lg pb-space-sm md:flex-row'>
          <div className='flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg bg-surface-subtle-light/60 p-space-sm'>
            <div className='mb-space-xs flex items-center justify-between pb-space-xs'>
              <div className='flex items-center gap-1.5'>
                <span className='font-body-md-medium text-on-surface'>
                  {t('positions.assignPool')}
                </span>
                <span className='rounded-full bg-surface-container px-1.5 font-code-sm text-foreground-muted-light'>
                  {available.length}
                </span>
              </div>
              <label className='flex cursor-pointer items-center gap-1.5 font-label-sm text-foreground-muted-light select-none hover:text-on-surface'>
                <Checkbox
                  checked={allFilteredChecked}
                  onCheckedChange={(value) => {
                    if (value === true) {
                      setCheckedLeft(available.map((user) => user.id))
                    } else {
                      setCheckedLeft([])
                    }
                  }}
                />
                <span>{t('positions.assignSelectFiltered')}</span>
              </label>
            </div>
            <div className='mb-space-xs space-y-space-xs'>
              <div className='relative flex items-center'>
                <MaterialIcon
                  name='search'
                  size={18}
                  className='absolute left-2.5 text-foreground-muted-light'
                />
                <Input
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder={t('positions.assignSearchPlaceholder')}
                  className='h-8 border-input bg-transparent pl-8 shadow-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20'
                />
              </div>
              <div className='flex items-center gap-space-xs'>
                <Select value={deptFilter} onValueChange={setDeptFilter}>
                  <SelectTrigger
                    size='sm'
                    className='h-7 min-w-0 flex-1 rounded-md border-0 bg-surface-container-lowest px-2 font-label-sm text-on-surface-variant shadow-none data-[size=sm]:h-7'
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position='popper'>
                    <SelectGroup>
                      <SelectItem value='__all__'>
                        {t('positions.assignDeptAll')}
                      </SelectItem>
                      {(departments.data ?? []).map((dept) => (
                        <SelectItem key={dept.id} value={dept.id}>
                          {dept.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <span className='inline-flex h-7 items-center gap-1 rounded-md bg-surface-container-lowest px-2 font-label-sm text-foreground-muted-light'>
                  <MaterialIcon name='account_tree' size={14} />
                  {t('positions.assignOrgTree')}
                </span>
              </div>
            </div>
            {usersSeeded.seeded ? (
              <div className='mb-2 flex items-center gap-2 font-label-sm text-foreground-muted-light'>
                <DemoMark />
                <span>{t('positions.demoUsers')}</span>
              </div>
            ) : null}
            <div className='flex-1 space-y-1 overflow-y-auto pr-1'>
              {users.isPending && !usersSeeded.seeded ? (
                <p className='px-2 py-4 font-body-sm text-foreground-muted-light'>
                  {t('common.loading')}
                </p>
              ) : available.length === 0 ? (
                <EmptyPanel
                  dense
                  title={t('common.empty')}
                  description={t('common.noResult')}
                />
              ) : (
                available.map((user) => {
                  const checked = checkedLeft.includes(user.id)
                  return (
                    <div
                      key={user.id}
                      role='button'
                      tabIndex={0}
                      onClick={() =>
                        setCheckedLeft((current) =>
                          checked
                            ? current.filter((id) => id !== user.id)
                            : [...current, user.id]
                        )
                      }
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          setCheckedLeft((current) =>
                            checked
                              ? current.filter((id) => id !== user.id)
                              : [...current, user.id]
                          )
                        }
                      }}
                      className={cn(
                        'group flex w-full cursor-pointer items-center justify-between rounded-lg p-2 text-left transition-colors',
                        checked
                          ? 'bg-surface-container-lowest shadow-sm hover:bg-secondary-fixed/40'
                          : 'bg-surface-container-lowest/80 hover:bg-surface-container-lowest'
                      )}
                    >
                      <div className='flex min-w-0 items-center gap-2.5'>
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) =>
                            setCheckedLeft((current) =>
                              value === true
                                ? [...current, user.id]
                                : current.filter((id) => id !== user.id)
                            )
                          }
                          onClick={(event) => event.stopPropagation()}
                        />
                        <UserIdentity
                          size='sm'
                          user={toUserIdentity(user)}
                          emptyMeta={t('positions.assignNoMeta')}
                        />
                      </div>
                      <MaterialIcon
                        name={checked ? 'chevron_right' : 'add'}
                        size={18}
                        className='text-foreground-muted-light transition-colors group-hover:text-secondary'
                      />
                    </div>
                  )
                })
              )}
            </div>
          </div>

          <div className='flex items-center justify-center gap-2 px-1 py-1 md:flex-col'>
            <button
              type='button'
              aria-label={t('positions.assignAdd')}
              className='flex size-8 items-center justify-center rounded-lg bg-primary text-on-primary shadow-sm transition-all hover:opacity-90 active:scale-95'
              onClick={() => addUsers(checkedLeft)}
            >
              <MaterialIcon name='keyboard_arrow_right' size={18} />
            </button>
            <button
              type='button'
              aria-label={t('positions.assignRemove')}
              className='flex size-8 items-center justify-center rounded-lg bg-surface-container text-foreground-muted-light transition-all hover:bg-surface-subtle-light hover:text-on-surface active:scale-95'
              onClick={() => removeUsers(checkedRight)}
            >
              <MaterialIcon name='keyboard_arrow_left' size={18} />
            </button>
          </div>

          <div className='flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg bg-surface-subtle-light/60 p-space-sm'>
            <div className='mb-space-xs flex items-center justify-between pb-space-xs'>
              <div className='flex items-center gap-1.5'>
                <span className='font-body-md-medium text-on-surface'>
                  {t('positions.assignSelected')}
                </span>
                <span className='rounded-full bg-secondary-fixed px-1.5 font-code-sm font-semibold text-on-secondary-fixed'>
                  {t('positions.assignSelectedCount', { count: selectedCount })}
                </span>
              </div>
              <div className='flex items-center gap-2 font-label-sm'>
                <span className='font-medium text-status-success'>
                  {t('positions.assignAdded', { count: addedCount })}
                </span>
                <span className='text-foreground-muted-light'>
                  {t('positions.assignOriginal', { count: originalCount })}
                </span>
              </div>
            </div>
            <div className='mb-space-xs flex items-center justify-between px-1'>
              <span className='font-label-sm text-foreground-muted-light'>
                {t('positions.assignDutyHint')}
              </span>
              <button
                type='button'
                className='font-label-sm text-secondary hover:underline'
                onClick={setAllPrimary}
              >
                {t('positions.assignAllPrimary')}
              </button>
            </div>
            <div className='flex-1 space-y-space-xs overflow-y-auto pr-1'>
              {assigned.isPending && !selected ? (
                <p className='px-2 py-4 font-body-sm text-foreground-muted-light'>
                  {t('common.loading')}
                </p>
              ) : rows.length === 0 ? (
                <EmptyPanel
                  dense
                  title={t('common.empty')}
                  description={t('positions.assignEmptySelected')}
                />
              ) : (
                rows.map((row) => {
                  const user = resolveUser(row.userId)
                  const name =
                    row.snapshot?.nickname ||
                    user?.name ||
                    user?.username ||
                    row.userId
                  const code = row.snapshot?.userCode || user?.code || ''
                  const avatar = row.snapshot?.avatarUrl || user?.avatarUrl
                  const isNew = !originalIds.has(row.userId)
                  const rightChecked = checkedRight.includes(row.userId)
                  return (
                    <div
                      key={row.userId}
                      className={cn(
                        'space-y-2 rounded-lg p-2.5',
                        isNew
                          ? 'bg-surface-container-lowest shadow-sm'
                          : 'space-y-1.5 bg-surface-container-lowest/80',
                        rightChecked && 'ring-1 ring-secondary/40'
                      )}
                      onClick={() =>
                        setCheckedRight((current) =>
                          rightChecked
                            ? current.filter((id) => id !== row.userId)
                            : [...current, row.userId]
                        )
                      }
                    >
                      <div className='flex items-center justify-between gap-2'>
                        <div className='flex min-w-0 flex-1 items-center gap-2'>
                          <span
                            className={cn(
                              'size-2 shrink-0 rounded-full',
                              isNew ? 'bg-status-success' : 'bg-outline-variant'
                            )}
                            title={
                              isNew
                                ? t('positions.assignNewTag')
                                : t('positions.assignExistingTag')
                            }
                          />
                          <UserIdentity
                            size='sm'
                            user={{
                              name,
                              code,
                              avatarUrl: avatar,
                              department:
                                row.snapshot?.departmentName ||
                                user?.department,
                              position:
                                row.snapshot?.jobTitle || user?.jobTitle,
                            }}
                            emptyMeta={t('positions.assignNoMeta')}
                            className='min-w-0 flex-1'
                          />
                        </div>
                        <div className='flex shrink-0 items-center gap-1.5'>
                          <span
                            className={cn(
                              'rounded px-1.5 py-0.5 font-label-sm font-medium',
                              isNew
                                ? 'bg-status-success-bg-light text-status-success dark:bg-status-success-bg-dark'
                                : 'bg-surface-subtle-light text-foreground-muted-light'
                            )}
                          >
                            {isNew
                              ? t('positions.assignNewTag')
                              : t('positions.assignExistingTag')}
                          </span>
                          <button
                            type='button'
                            aria-label={t('positions.assignRemoveOne')}
                            className='rounded p-0.5 text-foreground-muted-light transition-colors hover:text-status-destructive'
                            onClick={(event) => {
                              event.stopPropagation()
                              removeUsers([row.userId])
                            }}
                          >
                            <MaterialIcon
                              name={isNew ? 'close' : 'delete_outline'}
                              size={16}
                            />
                          </button>
                        </div>
                      </div>
                      {isNew ? (
                        <div className='flex items-center justify-between gap-2 pt-1'>
                          <div className='flex items-center gap-1 rounded-md bg-surface-subtle-light p-0.5'>
                            <button
                              type='button'
                              className={cn(
                                'rounded px-2 py-0.5 font-label-sm',
                                row.dutyType === 'PRIMARY'
                                  ? 'bg-surface-container-lowest font-medium text-on-surface shadow-xs'
                                  : 'text-foreground-muted-light hover:text-on-surface'
                              )}
                              onClick={(event) => {
                                event.stopPropagation()
                                setDuty(row.userId, 'PRIMARY')
                              }}
                            >
                              {t('positions.assignPrimary')}
                            </button>
                            <button
                              type='button'
                              className={cn(
                                'rounded px-2 py-0.5 font-label-sm',
                                row.dutyType === 'SECONDARY'
                                  ? 'bg-surface-container-lowest font-medium text-secondary shadow-xs'
                                  : 'text-foreground-muted-light hover:text-on-surface'
                              )}
                              onClick={(event) => {
                                event.stopPropagation()
                                setDuty(row.userId, 'SECONDARY')
                              }}
                            >
                              {t('positions.assignSecondary')}
                            </button>
                          </div>
                          <div className='flex items-center gap-1 font-label-sm text-foreground-muted-light'>
                            <MaterialIcon
                              name={row.effectiveAt ? 'calendar_today' : 'bolt'}
                              size={14}
                            />
                            <span>
                              {row.effectiveAt
                                ? t('positions.assignNextMonday')
                                : t('positions.assignImmediate')}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className='flex items-center justify-between font-label-sm text-foreground-muted-light'>
                          <span>
                            {t('positions.assignExistingMeta', {
                              duty:
                                row.dutyType === 'SECONDARY'
                                  ? t('positions.assignSecondaryShort')
                                  : t('positions.assignPrimaryShort'),
                              days: daysSince(row.assignedAt),
                            })}
                          </span>
                          <span className='font-code-sm'>AUTH_INHERITED</span>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>

        <div className='mx-space-lg mb-space-sm flex flex-wrap items-center justify-between gap-space-sm rounded-lg bg-surface-subtle-light/40 p-space-sm'>
          <label className='flex cursor-pointer items-center gap-2 select-none'>
            <Checkbox
              checked={notify}
              onCheckedChange={(v) => setNotify(v === true)}
            />
            <span className='font-body-sm text-on-surface'>
              {t('positions.assignNotify')}
            </span>
          </label>
          <label className='flex cursor-pointer items-center gap-2 select-none'>
            <Checkbox
              checked={writeAudit}
              onCheckedChange={(v) => setWriteAudit(v === true)}
            />
            <span className='font-body-sm text-on-surface'>
              {t('positions.assignAudit')}
            </span>
          </label>
        </div>

        <div className='flex flex-col items-center justify-between gap-space-sm bg-surface-container-lowest px-space-lg py-space-md sm:flex-row'>
          <div className='flex items-center gap-space-sm font-label-sm text-foreground-muted-light'>
            <span className='flex items-center gap-1'>
              <MaterialIcon name='verified_user' size={15} />
              {t('positions.assignOperator', { name: operator })}
            </span>
            <span className='hidden h-3 w-px bg-outline-variant/60 sm:block' />
            <span
              className={cn(
                'flex items-center gap-1 font-medium',
                quotaOk ? 'text-status-success' : 'text-status-destructive'
              )}
            >
              <MaterialIcon
                name={quotaOk ? 'check_circle' : 'error'}
                size={15}
              />
              {capacity != null
                ? t(
                    quotaOk
                      ? 'positions.assignQuotaValid'
                      : 'positions.assignQuotaInvalid',
                    { selected: selectedCount, capacity }
                  )
                : t('positions.assignQuotaUnlimited')}
            </span>
          </div>
          <div className='flex w-full items-center justify-end gap-space-sm sm:w-auto'>
            <Button
              type='button'
              className='h-9 bg-transparent px-4 text-on-surface hover:bg-surface-subtle-light'
              variant='secondary'
              onClick={onClose}
            >
              {t('positions.assignCancel')}
            </Button>
            <Button
              type='button'
              className='h-9 bg-secondary px-5 text-on-secondary shadow-sm hover:opacity-95'
              isLoading={save.isPending}
              disabled={assigned.isPending || !quotaOk}
              onClick={() => save.mutate()}
            >
              <MaterialIcon name='check' size={18} />
              {t('positions.assignConfirm')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
