import type { ReactNode } from 'react'
import type { User } from '@/types/system'
import { cn } from '@/lib/utils'

export type UserIdentityData = {
  name?: string | null
  username?: string | null
  code?: string | null
  avatarUrl?: string | null
  department?: string | null
  position?: string | null
}

const AVATAR_SIZE = {
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-[11px]',
  lg: 'size-9 text-[12px]',
} as const

export function userDisplayName(user: UserIdentityData) {
  return (user.name || user.username || user.code || '—').trim() || '—'
}

export function userInitials(user: UserIdentityData, length = 1) {
  const text = userDisplayName(user)
  if (text === '—') return '?'
  return text.slice(0, Math.max(1, length))
}

export function toUserIdentity(user: User): UserIdentityData {
  return {
    name: user.name,
    username: user.username,
    code: user.code,
    avatarUrl: user.avatarUrl,
    department: user.department,
    position: user.jobTitle,
  }
}

export function UserIdentity({
  user,
  size = 'md',
  showUsername = false,
  showDepartment = true,
  showPosition = true,
  emptyMeta,
  trailing,
  className,
  avatarClassName,
  nameClassName,
  metaClassName,
}: {
  user: UserIdentityData
  size?: keyof typeof AVATAR_SIZE
  showUsername?: boolean
  showDepartment?: boolean
  showPosition?: boolean
  /** 部门/职位均为空时的占位文案 */
  emptyMeta?: string
  trailing?: ReactNode
  className?: string
  avatarClassName?: string
  nameClassName?: string
  metaClassName?: string
}) {
  const name = userDisplayName(user)
  const metaParts = [
    showDepartment ? user.department?.trim() : '',
    showPosition ? user.position?.trim() : '',
  ].filter(Boolean) as string[]
  const meta =
    metaParts.length > 0
      ? metaParts.join(' · ')
      : emptyMeta?.trim() || undefined
  const usernameLine =
    showUsername && user.username ? `@${user.username}` : undefined

  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      {user.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt=''
          className={cn(
            'shrink-0 rounded-full bg-surface-container object-cover',
            AVATAR_SIZE[size],
            avatarClassName
          )}
        />
      ) : (
        <span
          className={cn(
            'flex shrink-0 items-center justify-center rounded-full bg-secondary-fixed font-label-md font-semibold text-on-secondary-fixed',
            AVATAR_SIZE[size],
            avatarClassName
          )}
        >
          {userInitials(user)}
        </span>
      )}
      <div className='flex min-w-0 flex-1 flex-col'>
        <div className='flex min-w-0 items-center gap-1.5'>
          <span
            className={cn(
              'truncate font-body-md-medium text-on-surface',
              size === 'sm' && 'text-[13px]',
              nameClassName
            )}
          >
            {name}
          </span>
          {trailing}
        </div>
        {usernameLine ? (
          <span
            className={cn(
              'truncate font-body-sm text-foreground-muted-light',
              size === 'sm' && 'text-[11px]',
              metaClassName
            )}
          >
            {usernameLine}
          </span>
        ) : null}
        {meta ? (
          <span
            className={cn(
              'truncate font-label-sm text-foreground-muted-light',
              size === 'sm' && 'text-[11px]',
              metaClassName
            )}
          >
            {meta}
          </span>
        ) : null}
      </div>
    </div>
  )
}
