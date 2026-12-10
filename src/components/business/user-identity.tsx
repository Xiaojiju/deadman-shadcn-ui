import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import {
  userDisplayName,
  userInitials,
  type UserIdentityData,
} from '@/components/business/user-identity-data'

const AVATAR_SIZE = {
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-[11px]',
  lg: 'size-9 text-[12px]',
} as const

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
            'flex shrink-0 items-center justify-center rounded-full bg-primary font-label-md font-semibold text-primary-foreground',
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
