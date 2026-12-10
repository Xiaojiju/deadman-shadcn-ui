import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { signOut } from '@/api/auth'
import { useAuthority } from '@/api/authority'
import { profileApi } from '@/api/system'
import { cn, formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { MaterialIcon } from '@/components/business/material-icon'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { PasswordField } from '@/components/business/password-field'
import { useAppearance } from '@/components/providers/appearance-context'

function scorePassword(value: string) {
  let score = 0
  if (value.length >= 8) score += 1
  if (value.length >= 12) score += 1
  if (/[A-Za-z]/.test(value) && /\d/.test(value)) score += 1
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1
  if (/[^A-Za-z0-9]/.test(value)) score += 1
  return Math.min(score, 3)
}

export function PasswordPage() {
  const { t } = useTranslation()
  const { appearance } = useAppearance()
  const { canOpen, isPending } = useAuthority()
  const profile = useQuery({ queryKey: ['profile'], queryFn: profileApi.get })
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const match = next.length > 0 && next === confirm
  const valid = next.length >= 8 && next.length <= 128
  const score = useMemo(() => scorePassword(next), [next])
  const rules = [
    {
      ok: next.length >= 8 && next.length <= 128,
      label: t('settings.passwordRuleLen'),
    },
    {
      ok: /[A-Za-z]/.test(next) && /\d/.test(next),
      label: t('settings.passwordRuleCombo'),
    },
    {
      ok: current.length > 0 && next.length > 0 && current !== next,
      label: t('settings.passwordRuleHistory'),
    },
  ]

  const save = useMutation({
    mutationFn: () => profileApi.changePassword(current, next),
    onSuccess: () => {
      toast.success(t('settings.passwordUpdated'))
      signOut()
      window.location.replace('#/login')
    },
    onError: () => toast.error(t('common.error')),
  })

  if (isPending) return <PageStatus loading />
  if (!canOpen('/settings/password')) return <Forbidden />

  const tips = [
    ['repeat_on', 'settings.tipReuse', 'settings.tipReuseHint'],
    ['devices', 'settings.tipTerminal', 'settings.tipTerminalHint'],
    ['schedule', 'settings.tipRotate', 'settings.tipRotateHint'],
    ['phonelink_lock', 'settings.tipMfa', 'settings.tipMfaHint'],
  ] as const

  const lastChanged = profile.data?.createTime
    ? formatDateTime(profile.data.createTime, appearance.locale)
    : '—'
  const sessionIp = profile.data?.lastLoginIp || '—'

  return (
    <div className='flex w-full flex-col gap-space-lg'>
      <div className='grid grid-cols-1 items-start gap-space-lg xl:grid-cols-[minmax(0,1fr)_320px]'>
        <form
          className='space-y-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-sm'
          onSubmit={(event) => {
            event.preventDefault()
            if (!current || !valid || !match) return
            save.mutate()
          }}
        >
          <div className='space-y-1 border-b border-border-light/60 pb-space-md'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <div className='flex flex-wrap items-center gap-2'>
                <h2 className='font-headline-sm text-on-surface'>
                  {t('settings.password')} Password
                </h2>
                <span className='inline-flex items-center gap-1 rounded bg-surface-subtle-light px-2 py-0.5 font-code-sm text-foreground-muted-light'>
                  <MaterialIcon
                    name='shield_locked'
                    size={13}
                    className='text-status-success'
                  />
                  {t('settings.hashProtected')}
                </span>
              </div>
              <div className='inline-flex items-center gap-1 font-label-sm text-foreground-muted-light'>
                <MaterialIcon name='history' size={15} />
                {t('settings.lastPasswordChange')}
                <time className='font-code-sm text-on-surface'>
                  {lastChanged}
                </time>
              </div>
            </div>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('settings.passwordDescLong')}
            </p>
          </div>

          <div className='flex flex-col gap-2'>
            <div className='flex items-center justify-between'>
              <label
                className='font-label-md text-on-surface'
                htmlFor='current'
              >
                {t('settings.currentPassword')}{' '}
                <span className='text-status-destructive'>*</span>
              </label>
              <span className='font-label-sm text-secondary'>
                {t('settings.forgotPassword')}
              </span>
            </div>
            <div className='relative'>
              <MaterialIcon
                name='key'
                size={18}
                className='pointer-events-none absolute top-2.5 left-3 text-foreground-muted-light'
              />
              <PasswordField
                id='current'
                value={current}
                autoComplete='current-password'
                className='h-9 bg-transparent pl-9'
                placeholder={t('settings.currentPassword')}
                onChange={(event) => setCurrent(event.target.value)}
              />
            </div>
            <p className='inline-flex items-center gap-1 font-body-sm text-foreground-muted-light'>
              <MaterialIcon name='shield' size={14} />
              {t('settings.currentPasswordHint')}
            </p>
          </div>

          <div className='flex flex-col gap-2 pt-space-xs'>
            <label className='font-label-md text-on-surface' htmlFor='next'>
              {t('settings.newPassword')}{' '}
              <span className='text-status-destructive'>*</span>
            </label>
            <div className='relative'>
              <MaterialIcon
                name='lock_reset'
                size={18}
                className='pointer-events-none absolute top-2.5 left-3 text-foreground-muted-light'
              />
              <PasswordField
                id='next'
                value={next}
                autoComplete='new-password'
                className='h-9 bg-transparent pl-9'
                placeholder={t('settings.passwordRule')}
                onChange={(event) => setNext(event.target.value)}
              />
            </div>
            <div className='space-y-1 pt-space-xs'>
              <div className='flex items-center justify-between font-label-sm'>
                <span className='text-foreground-muted-light'>
                  {t('settings.strengthLabel')}
                </span>
                <span
                  className={cn(
                    'font-body-md-medium',
                    score <= 1
                      ? 'text-status-destructive'
                      : score === 2
                        ? 'text-status-warning'
                        : 'text-status-success'
                  )}
                >
                  {t(
                    score <= 1
                      ? 'settings.strengthWeak'
                      : score === 2
                        ? 'settings.strengthMedium'
                        : 'settings.strengthStrong'
                  )}
                </span>
              </div>
              <div className='grid h-1.5 grid-cols-3 gap-1.5 overflow-hidden rounded-full bg-surface-subtle-light p-0.5'>
                {[1, 2, 3].map((level) => (
                  <div
                    key={level}
                    className={cn(
                      'h-full rounded-full transition-all',
                      score >= level
                        ? score <= 1
                          ? 'bg-status-destructive'
                          : score === 2
                            ? 'bg-status-warning'
                            : 'bg-status-success'
                        : 'bg-surface-subtle-light'
                    )}
                  />
                ))}
              </div>
            </div>
            <div className='mt-2 space-y-1.5 rounded-lg bg-surface-container-low p-space-sm'>
              <div className='font-label-sm text-on-surface-variant'>
                {t('settings.credentialBaseline')}
              </div>
              <ul className='space-y-1 font-body-sm'>
                {rules.map((rule) => (
                  <li
                    key={rule.label}
                    className={cn(
                      'flex items-center gap-1.5',
                      rule.ok
                        ? 'text-status-success'
                        : 'text-foreground-muted-light'
                    )}
                  >
                    <MaterialIcon
                      name={rule.ok ? 'check_circle' : 'radio_button_unchecked'}
                      size={16}
                    />
                    <span>{rule.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className='flex flex-col gap-2 pt-space-xs'>
            <label className='font-label-md text-on-surface' htmlFor='confirm'>
              {t('settings.confirmPassword')}{' '}
              <span className='text-status-destructive'>*</span>
            </label>
            <div className='relative'>
              <MaterialIcon
                name='verified'
                size={18}
                className='pointer-events-none absolute top-2.5 left-3 text-foreground-muted-light'
              />
              <PasswordField
                id='confirm'
                value={confirm}
                autoComplete='new-password'
                className='h-9 bg-transparent pl-9'
                placeholder={t('settings.confirmPassword')}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </div>
            <p
              className={cn(
                'inline-flex items-center gap-1 font-body-sm',
                confirm
                  ? match
                    ? 'text-status-success'
                    : 'text-status-destructive'
                  : 'text-foreground-muted-light'
              )}
            >
              <MaterialIcon name='info' size={14} />
              {confirm
                ? match
                  ? t('settings.passwordMatch')
                  : t('settings.passwordMismatch')
                : t('settings.confirmPasswordHint')}
            </p>
          </div>

          <div className='space-y-space-md pt-space-sm'>
            <div className='flex flex-wrap items-center gap-space-sm'>
              <Button
                type='submit'
                isLoading={save.isPending}
                disabled={!current || !valid || !match}
              >
                <MaterialIcon name='save' size={18} />
                {t('settings.updatePassword')}
              </Button>
              <Button
                type='button'
                variant='secondary'
                onClick={() => {
                  setCurrent('')
                  setNext('')
                  setConfirm('')
                }}
              >
                {t('settings.resetForm')}
              </Button>
            </div>
            <div className='flex gap-3 rounded-xl border border-status-warning/30 bg-status-warning-bg-light p-4 text-on-surface'>
              <MaterialIcon
                name='warning'
                size={20}
                className='mt-0.5 text-status-warning'
              />
              <div>
                <div className='font-body-md-medium'>
                  {t('settings.sessionRefreshHint')}
                </div>
                <p className='mt-1 font-body-sm text-on-surface-variant'>
                  {t('settings.sessionRefreshBody')}
                </p>
              </div>
            </div>
          </div>
        </form>

        <div className='flex flex-col gap-space-md'>
          <div className='space-y-space-sm rounded-xl border border-border-light/60 bg-surface-container-lowest p-space-md shadow-xs'>
            <div className='flex items-center justify-between border-b border-border-light/60 pb-space-xs'>
              <div className='inline-flex items-center gap-space-xs font-body-md-medium'>
                <MaterialIcon
                  name='speed'
                  size={18}
                  className='text-secondary'
                />
                {t('settings.healthTitle')}
              </div>
              <span className='rounded-full bg-status-success-bg-light px-2 py-0.5 font-code-sm text-status-success'>
                {t('settings.healthScore', { score: 85 })}
              </span>
            </div>
            <div className='flex items-center gap-space-md py-1'>
              <div className='flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-secondary-fixed text-secondary'>
                <span className='font-headline-md font-bold'>85</span>
              </div>
              <div className='space-y-1'>
                <div className='font-label-sm text-on-surface'>
                  {t('settings.healthTier')}
                </div>
                <p className='font-body-sm text-foreground-muted-light'>
                  {t('settings.healthHint')}
                </p>
              </div>
            </div>
            <div className='flex items-center justify-between rounded-lg bg-surface-subtle-light px-2.5 py-1.5 font-label-sm text-foreground-muted-light'>
              <span>{t('settings.healthAction')}</span>
              <span className='inline-flex items-center gap-0.5 text-secondary'>
                {t('settings.healthConfigure')}
                <MaterialIcon name='arrow_forward' size={14} />
              </span>
            </div>
          </div>

          <div className='space-y-space-sm rounded-xl border border-border-light/60 bg-surface-container-lowest p-space-md shadow-xs'>
            <div className='flex items-center justify-between border-b border-border-light/60 pb-space-xs'>
              <div className='inline-flex items-center gap-space-xs font-body-md-medium'>
                <MaterialIcon
                  name='devices'
                  size={18}
                  className='text-secondary'
                />
                {t('settings.sessionsTitle')}
              </div>
              <button
                type='button'
                className='inline-flex items-center gap-0.5 font-label-sm text-status-destructive hover:underline'
                onClick={() => toast.message(t('settings.logoutOtherDevices'))}
              >
                <MaterialIcon name='power_settings_new' size={14} />
                {t('settings.logoutOtherDevices')}
              </button>
            </div>
            <div className='space-y-2 pt-0.5'>
              <div className='flex items-center justify-between rounded-lg border border-status-success/20 bg-status-success-bg-light/50 p-2'>
                <div className='flex items-center gap-2'>
                  <MaterialIcon
                    name='laptop_mac'
                    size={18}
                    className='text-status-success'
                  />
                  <div>
                    <div className='flex items-center gap-1.5'>
                      <span className='font-body-sm'>Chrome (macOS)</span>
                      <span className='rounded bg-status-success px-1.5 py-0.5 font-code-sm text-[11px] text-white'>
                        {t('settings.currentSession')}
                      </span>
                    </div>
                    <div className='font-code-sm text-[11px] text-foreground-muted-light'>
                      IP: {sessionIp}
                    </div>
                  </div>
                </div>
                <MaterialIcon
                  name='check_circle'
                  size={16}
                  className='text-status-success'
                />
              </div>
              <div className='flex items-center justify-between rounded-lg bg-surface-subtle-light p-2'>
                <div className='flex items-center gap-2'>
                  <MaterialIcon
                    name='smartphone'
                    size={18}
                    className='text-foreground-muted-light'
                  />
                  <div>
                    <div className='font-body-sm'>
                      {t('settings.deviceIos')}
                    </div>
                    <div className='font-code-sm text-[11px] text-foreground-muted-light'>
                      {t('settings.deviceIosMeta')}
                    </div>
                  </div>
                </div>
                <button
                  type='button'
                  className='font-label-sm text-status-destructive hover:underline'
                  onClick={() => toast.message(t('settings.sessionRemove'))}
                >
                  {t('settings.sessionRemove')}
                </button>
              </div>
            </div>
          </div>

          <div className='space-y-space-sm rounded-xl border border-border-light/60 bg-surface-container-lowest p-space-md shadow-xs'>
            <div className='flex items-center justify-between border-b border-border-light/60 pb-space-xs'>
              <div className='inline-flex items-center gap-space-xs font-body-md-medium'>
                <MaterialIcon
                  name='policy'
                  size={18}
                  className='text-secondary'
                />
                {t('settings.lifecycleTitle')}
              </div>
              <span className='font-code-sm text-foreground-muted-light'>
                {t('settings.lifecycleBadge')}
              </span>
            </div>
            <div className='space-y-2 pt-1 font-body-sm'>
              <div className='flex items-center justify-between'>
                <span className='inline-flex items-center gap-1 text-foreground-muted-light'>
                  <MaterialIcon name='timelapse' size={16} />
                  {t('settings.lifecycleRemain')}
                </span>
                <span className='font-body-md-medium'>
                  {t('settings.lifecycleRemainValue', { days: 45, total: 90 })}
                </span>
              </div>
              <div className='flex items-center justify-between'>
                <span className='inline-flex items-center gap-1 text-foreground-muted-light'>
                  <MaterialIcon name='history_toggle_off' size={16} />
                  {t('settings.lifecycleHistory')}
                </span>
                <span className='font-body-md-medium'>
                  {t('settings.lifecycleHistoryValue')}
                </span>
              </div>
            </div>
          </div>

          <div className='space-y-space-sm rounded-xl border border-border-light/60 bg-surface-container-lowest p-space-md shadow-xs'>
            <div className='flex items-center justify-between border-b border-border-light/60 pb-space-xs'>
              <div className='font-body-md-medium'>
                {t('settings.auditTitle')}
              </div>
              <span className='font-label-sm text-secondary'>
                {t('settings.auditFull')}
              </span>
            </div>
            <ul className='space-y-2 pt-1 font-body-sm'>
              <li className='flex items-start justify-between gap-2'>
                <span>{t('settings.auditLoginOk')}</span>
                <span className='shrink-0 font-code-sm text-foreground-muted-light'>
                  {profile.data?.lastLoginTime
                    ? formatDateTime(
                        profile.data.lastLoginTime,
                        appearance.locale
                      )
                    : '—'}
                </span>
              </li>
              <li className='flex items-start justify-between gap-2'>
                <span>{t('settings.auditDeviceLogin')}</span>
                <span className='shrink-0 font-code-sm text-foreground-muted-light'>
                  —
                </span>
              </li>
              <li className='flex items-start justify-between gap-2'>
                <span>{t('settings.auditPasswordRotate')}</span>
                <span className='shrink-0 font-code-sm text-foreground-muted-light'>
                  {lastChanged}
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className='space-y-space-md rounded-xl bg-secondary-fixed/35 p-space-lg'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div>
            <h2 className='font-headline-sm'>
              {t('settings.securityTipsTitle')}
            </h2>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('settings.securityTipsBody')}
            </p>
          </div>
          <span className='rounded bg-surface-container-lowest px-2 py-0.5 font-code-sm text-foreground-muted-light'>
            {t('settings.isoBadge')}
          </span>
        </div>
        <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
          {tips.map(([icon, title, hint]) => (
            <div
              key={title}
              className='rounded-xl bg-surface-container-lowest p-4 shadow-xs'
            >
              <div className='mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-secondary-fixed text-on-secondary-fixed'>
                <MaterialIcon name={icon} size={16} />
              </div>
              <div className='font-body-md-medium'>{t(title)}</div>
              <p className='mt-1 font-body-sm text-foreground-muted-light'>
                {t(hint)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
