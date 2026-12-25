import { useMemo, useState } from 'react'
import type { Department, Role, User } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { DepartmentOrgTree } from '@/components/business/department-org-tree'
import { collectDepartmentDescendantIds } from '@/components/business/department-tree-data'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { UserIdentity } from '@/components/business/user-identity'
import { toUserIdentity } from '@/components/business/user-identity-data'

function parseIds(value: string | undefined) {
  if (!value?.trim()) return [] as string[]
  return value
    .split(/[,，\s]+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function userInDepartment(
  user: User,
  deptId: string,
  departments: Department[]
) {
  if (!deptId) return true
  const selectedId = String(deptId)
  const scope = new Set(
    [...collectDepartmentDescendantIds(selectedId, departments)].map((id) =>
      String(id)
    )
  )
  if (user.departmentId && scope.has(String(user.departmentId))) return true
  if ((user.departmentIds ?? []).some((id) => scope.has(String(id)))) return true
  const selected = departments.find((item) => String(item.id) === selectedId)
  return Boolean(selected?.name && user.department === selected.name)
}

/**
 * 审批人用户选择：Dialog 左部门树 + 右用户列表（单选/多选）。
 */
export function UserAssigneePicker({
  users,
  departments,
  value,
  multiple = false,
  disabled,
  placeholder,
  open: controlledOpen,
  onOpenChange,
  onChange,
}: {
  users: User[]
  departments: Department[]
  /** 逗号分隔用户 ID，或单 ID */
  value: string
  multiple?: boolean
  disabled?: boolean
  placeholder?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onChange: (nextValue: string) => void
}) {
  const { t } = useTranslation()
  const prompt = placeholder ?? t('copy.pick.singleTitle')
  const [localOpen, setLocalOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [deptId, setDeptId] = useState('')
  const [draft, setDraft] = useState<{ value: string; ids: string[] }>()

  const open = controlledOpen ?? localOpen
  const selectedIds = useMemo(() => parseIds(value), [value])
  const draftIds = draft?.value === value ? draft.ids : selectedIds
  const selectedUsers = useMemo(
    () =>
      selectedIds
        .map((id) => users.find((user) => String(user.id) === String(id)))
        .filter((user): user is User => Boolean(user)),
    [selectedIds, users]
  )

  function changeOpen(nextOpen: boolean) {
    setDraft(undefined)
    setQuery('')
    setDeptId('')
    if (controlledOpen === undefined) setLocalOpen(nextOpen)
    onOpenChange?.(nextOpen)
  }

  const filteredUsers = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return users.filter((user) => {
      if (!userInDepartment(user, deptId, departments)) return false
      if (!keyword) return true
      const hay = [
        user.name,
        user.username,
        user.code,
        user.department,
        user.jobTitle,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(keyword)
    })
  }, [users, departments, deptId, query])

  function toggleDraft(id: string, checked: boolean) {
    setDraft((current) => {
      const ids = current?.value === value ? current.ids : selectedIds
      const nextId = String(id)
      if (!multiple) return { value, ids: checked ? [nextId] : [] }
      if (!checked) {
        return { value, ids: ids.filter((item) => String(item) !== nextId) }
      }
      return {
        value,
        ids: ids.some((item) => String(item) === nextId) ? ids : [...ids, nextId],
      }
    })
  }

  function confirm() {
    onChange([...new Set(draftIds)].join(','))
    changeOpen(false)
  }

  const draftUsers = draftIds
    .map((id) => users.find((user) => String(user.id) === String(id)))
    .filter((user): user is User => Boolean(user))

  return (
    <div className='space-y-1.5'>
      {selectedUsers.length > 0 ? (
        <div className='flex flex-wrap gap-1.5'>
          {selectedUsers.map((user) => (
            <div
              key={user.id}
              className='inline-flex max-w-full items-center gap-1 rounded-lg border border-border-light/60 bg-surface-container-lowest px-2 py-1.5'
            >
              <UserIdentity
                size='sm'
                user={toUserIdentity(user)}
                className='min-w-0'
              />
              <button
                type='button'
                disabled={disabled}
                className='shrink-0 text-foreground-muted-light hover:text-status-destructive'
                onClick={() =>
                  onChange(selectedIds.filter((id) => id !== user.id).join(','))
                }
              >
                <MaterialIcon name='close' size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <Button
        type='button'
        variant='outline'
        disabled={disabled}
        className='h-9 w-full justify-between font-body-sm'
        onClick={() => changeOpen(true)}
      >
        <span className='truncate text-foreground-muted-light'>
          {selectedUsers.length
            ? multiple
              ? t('copy.pick.selectedCount', { count: selectedUsers.length })
              : t('copy.pick.change')
            : prompt}
        </span>
        <MaterialIcon name='group' size={16} />
      </Button>

      <Dialog
        open={open}
        onClose={() => changeOpen(false)}
        title={
          multiple ? t('copy.pick.multiTitle') : t('copy.pick.singleTitle')
        }
        description={t('copy.pick.description')}
        className='max-w-3xl'
        overlayClassName='z-[70]'
        bodyClassName='p-0'
        footer={
          <div className='flex items-center justify-between gap-2'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('copy.pick.selected', { count: draftIds.length })}
            </span>
            <div className='flex gap-2'>
              <Button variant='outline' onClick={() => changeOpen(false)}>
                取消
              </Button>
              <Button
                onClick={confirm}
                disabled={!multiple && draftIds.length === 0}
              >
                确定
              </Button>
            </div>
          </div>
        }
      >
        <div className='grid min-h-105 grid-cols-1 md:grid-cols-[240px_1fr]'>
          <aside className='border-b border-border-light p-3 md:border-r md:border-b-0'>
            <DepartmentOrgTree
              departments={departments}
              selectedId={deptId}
              onSelect={setDeptId}
              dense
              className='h-95'
            />
          </aside>
          <div className='flex min-h-0 flex-col gap-2 p-3'>
            <div className='relative shrink-0'>
              <MaterialIcon
                name='search'
                size={15}
                className='pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-foreground-muted-light'
              />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('copy.pick.searchUser')}
                className='h-8 pl-7'
              />
            </div>
            {draftUsers.length > 0 ? (
              <div className='flex flex-wrap gap-1.5'>
                {draftUsers.map((user) => (
                  <span
                    key={user.id}
                    className='inline-flex max-w-full items-center gap-1 rounded-full bg-secondary-fixed/50 px-2 py-0.5 font-label-sm text-secondary'
                  >
                    <span className='truncate'>
                      {user.name || user.username}
                    </span>
                    <button
                      type='button'
                      onClick={() => toggleDraft(user.id, false)}
                    >
                      <MaterialIcon name='close' size={12} />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <div className='min-h-0 flex-1 space-y-1 overflow-y-auto'>
              {filteredUsers.length === 0 ? (
                <EmptyPanel
                  dense
                  title={t('copy.pick.emptyUsers')}
                  description={t('copy.pick.emptyUsersHint')}
                />
              ) : (
                filteredUsers.map((user) => {
                  const checked = draftIds.some(
                    (id) => String(id) === String(user.id)
                  )
                  return (
                    <label
                      key={user.id}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-lg border border-transparent p-2 hover:bg-surface-subtle-light',
                        checked && 'border-secondary/20 bg-surface-container'
                      )}
                    >
                      {multiple ? (
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) =>
                            toggleDraft(user.id, value === true)
                          }
                          className='shrink-0'
                        />
                      ) : (
                        <input
                          type='radio'
                          name='process-user-assignee-dialog'
                          checked={checked}
                          onChange={() => toggleDraft(user.id, true)}
                          className='accent-secondary'
                        />
                      )}
                      <UserIdentity
                        size='md'
                        user={toUserIdentity(user)}
                        className='min-w-0 flex-1'
                      />
                    </label>
                  )
                })
              )}
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  )
}

/**
 * 角色池选择：展示角色名与编码，写入 roleCode。
 */
export function RoleAssigneePicker({
  roles,
  value,
  disabled,
  placeholder,
  onChange,
}: {
  roles: Role[]
  /** 角色编码 */
  value: string
  disabled?: boolean
  placeholder?: string
  onChange: (roleCode: string) => void
}) {
  const { t } = useTranslation()
  const prompt = placeholder ?? t('copy.pick.rolePlaceholder')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const enabledRoles = useMemo(
    () => roles.filter((role) => role.enabled !== false),
    [roles]
  )
  const selected = enabledRoles.find((role) => role.code === value)
  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return enabledRoles
    return enabledRoles.filter((role) => {
      const hay = [role.name, role.code, role.description]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(keyword)
    })
  }, [enabledRoles, query])

  return (
    <div className='space-y-1.5'>
      {selected ? (
        <div className='flex items-center gap-2 rounded-lg border border-border-light/60 bg-surface-container-lowest px-2.5 py-2'>
          <span className='flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary-fixed text-secondary'>
            <MaterialIcon name='badge' size={16} />
          </span>
          <div className='min-w-0 flex-1'>
            <div className='truncate font-body-sm font-medium text-on-surface'>
              {selected.name}
            </div>
            <div className='truncate font-label-sm text-foreground-muted-light'>
              {selected.code}
              {typeof selected.members === 'number'
                ? t('copy.pick.members', { count: selected.members })
                : ''}
            </div>
          </div>
          <button
            type='button'
            disabled={disabled}
            className='shrink-0 text-foreground-muted-light hover:text-status-destructive'
            onClick={() => onChange('')}
          >
            <MaterialIcon name='close' size={14} />
          </button>
        </div>
      ) : null}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type='button'
            variant='outline'
            disabled={disabled}
            className='h-9 w-full justify-between font-body-sm'
          >
            <span className='truncate text-foreground-muted-light'>
              {selected ? selected.name : prompt}
            </span>
            <MaterialIcon name='expand_more' size={16} />
          </Button>
        </PopoverTrigger>
        <PopoverContent align='start' className='w-[min(100vw-2rem,320px)] p-2'>
          <div className='relative mb-2'>
            <MaterialIcon
              name='search'
              size={15}
              className='pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-foreground-muted-light'
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('copy.pick.roleSearch')}
              className='h-8 pl-7'
            />
          </div>
          <div className='max-h-64 space-y-1 overflow-y-auto'>
            {filtered.length === 0 ? (
              <EmptyPanel
                dense
                title={t('copy.pick.emptyRoles')}
                description={t('copy.pick.emptyRolesHint')}
              />
            ) : (
              filtered.map((role) => {
                const active = role.code === value
                return (
                  <button
                    key={role.id}
                    type='button'
                    onClick={() => {
                      onChange(role.code)
                      setOpen(false)
                    }}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-surface-subtle-light',
                      active && 'bg-surface-container ring-1 ring-secondary/20'
                    )}
                  >
                    <span className='flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary-fixed/60 text-secondary'>
                      <MaterialIcon name='badge' size={16} />
                    </span>
                    <span className='min-w-0 flex-1'>
                      <span className='block truncate font-body-sm font-medium text-on-surface'>
                        {role.name}
                      </span>
                      <span className='block truncate font-label-sm text-foreground-muted-light'>
                        {role.code}
                        {typeof role.members === 'number'
                          ? t('copy.pick.members', { count: role.members })
                          : ''}
                      </span>
                    </span>
                    {active ? (
                      <MaterialIcon
                        name='check'
                        size={16}
                        className='shrink-0 text-secondary'
                      />
                    ) : null}
                  </button>
                )
              })
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
