import { useEffect, useRef, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Keyboard, KeyRound, LogOut, ScrollText, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuthority } from '@/api/authority'
import { readSession, signOut } from '@/api/auth'
import { profileApi } from '@/api/system'
import { cn } from '@/lib/utils'
import { initials } from '@/components/business/user-identity-data'

export function AccountMenu({
  open,
  onClose,
  onOpenSearch,
  onOpenAudit,
}: {
  open: boolean
  onClose: () => void
  onOpenSearch?: () => void
  onOpenAudit?: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { canOpen } = useAuthority()
  const session = readSession()
  const profile = useQuery({
    queryKey: [
      'profile',
      session ? `${session.expiresAt}:${session.accessToken.slice(-16)}` : 'anon',
    ],
    queryFn: profileApi.get,
    enabled: Boolean(session),
  })
  const ref = useRef<HTMLDivElement>(null)
  const name = profile.data?.nickname || profile.data?.username || t('brand')
  const roles = profile.data?.roleCodes ?? []
  const canAccount = canOpen('/settings/account')
  const canPassword = canOpen('/settings/password')
  const canAudit = canOpen('/system/audit')

  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose()
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      ref={ref}
      className='absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-xl border border-border/60 bg-card shadow-2xl'
    >
      <div className='flex items-center gap-3 border-b border-border/60 p-4'>
        <span className='flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-secondary-fixed text-sm font-medium text-on-secondary-fixed'>
          {profile.data?.avatarUrl ? (
            <img
              src={profile.data.avatarUrl}
              alt=''
              className='h-full w-full object-cover'
            />
          ) : (
            initials(name) || 'A'
          )}
        </span>
        <div className='min-w-0'>
          <div className='truncate font-headline-sm'>{name}</div>
          <div className='truncate font-body-sm text-muted-foreground'>
            {profile.data?.username ?? ''}
          </div>
          <div className='mt-1 flex flex-wrap gap-1'>
            {roles.map((role) => (
              <span
                key={role}
                className='rounded bg-secondary-fixed px-1.5 py-0.5 font-label-sm text-on-secondary-fixed'
              >
                {role}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className='p-1.5'>
        {canAccount ? (
          <MenuRow
            icon={<Settings className='icon-chrome' />}
            label={t('header.settingsCenter')}
            hint={t('settings.account')}
            onClick={() => {
              onClose()
              void navigate({ to: '/settings/account' })
            }}
          />
        ) : null}
        {canPassword ? (
          <MenuRow
            icon={<KeyRound className='icon-chrome' />}
            label={t('header.password')}
            hint={t('header.jump')}
            onClick={() => {
              onClose()
              void navigate({ to: '/settings/password' })
            }}
          />
        ) : null}
        {canAudit ? (
          <MenuRow
            icon={<ScrollText className='icon-chrome' />}
            label={t('header.auditLog')}
            onClick={() => {
              onClose()
              onOpenAudit?.()
            }}
          />
        ) : null}
        <MenuRow
          icon={<Keyboard className='icon-chrome' />}
          label={t('header.shortcuts')}
          hint='⌘K'
          onClick={() => {
            onClose()
            onOpenSearch?.()
          }}
        />
      </div>
      <div className='border-t border-border/60 p-1.5'>
        <button
          type='button'
          className='flex w-full items-center justify-between rounded-lg px-3 py-2 font-body-md text-destructive hover:bg-destructive/5'
          onClick={() => {
            signOut()
            window.location.replace('#/login')
          }}
        >
          <span className='flex items-center gap-2'>
            <LogOut className='icon-chrome' />
            {t('header.signOut')}
          </span>
          <span className='font-code-sm text-muted-foreground'>⌥⇧Q</span>
        </button>
      </div>
    </div>
  )
}

function MenuRow({
  icon,
  label,
  hint,
  onClick,
  className,
}: {
  icon: ReactNode
  label: string
  hint?: string
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className={cn(
        'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left font-body-md hover:bg-muted',
        className
      )}
    >
      <span className='flex items-center gap-2'>
        {icon}
        {label}
      </span>
      {hint ? (
        <span className='rounded bg-muted px-1.5 py-0.5 font-label-sm text-muted-foreground'>
          {hint}
        </span>
      ) : null}
    </button>
  )
}
