import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { profileApi } from '@/api/system'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import { useAppearance } from '@/components/providers/appearance-context'

const accept = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const maxBytes = 10 * 1024 * 1024

export function AccountPage() {
  const { t } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const { appearance } = useAppearance()
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const profile = useQuery({ queryKey: ['profile'], queryFn: profileApi.get })
  const source = profile.data
    ? `${profile.data.userCode}|${profile.data.nickname ?? ''}|${profile.data.avatarUrl ?? ''}`
    : undefined
  const [form, setForm] = useState<{
    source?: string
    nickname: string
    avatar?: string
    dirty: boolean
  }>({ nickname: '', dirty: false })
  const [pendingUpload, setPendingUpload] = useState(false)
  const [savedFlash, setSavedFlash] = useState(false)
  const nickname =
    form.dirty && form.source === source
      ? form.nickname
      : (profile.data?.nickname ?? '')
  const avatar =
    form.dirty && form.source === source ? form.avatar : profile.data?.avatarUrl

  const save = useMutation({
    mutationFn: () => profileApi.update(nickname.trim(), avatar),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['profile'] })
      setPendingUpload(false)
      setSavedFlash(true)
      toast.success(t('settings.profileSynced'))
      window.setTimeout(() => setSavedFlash(false), 3200)
    },
    onError: () => toast.error(t('common.error')),
  })

  if (authPending) return <PageStatus loading />
  if (!canOpen('/settings/account')) return <Forbidden />

  const roles = profile.data?.roleCodes ?? []
  const accounts = profile.data?.accounts ?? []
  const enabled = profile.data?.status === 1
  const displayName = nickname || profile.data?.username || t('common.dash')
  const statusLabel = !profile.data
    ? t('common.dash')
    : enabled
      ? t('settings.statusActive')
      : t('common.disabled')

  function pickFile(file?: File) {
    if (!file) return
    if (!accept.includes(file.type) || file.size > maxBytes) {
      toast.error(t('settings.avatarSpec'))
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setForm({
        source,
        nickname,
        avatar: String(reader.result),
        dirty: true,
      })
      setPendingUpload(true)
    }
    reader.onerror = () => toast.error(t('common.error'))
    reader.readAsDataURL(file)
  }

  return (
    <div className='w-full space-y-space-xl rounded-xl bg-surface-container-lowest p-space-xl shadow-sm'>
      <div className='space-y-1 pb-space-md'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <h1 className='font-headline-lg tracking-tight text-on-surface'>
            {t('settings.account')}{' '}
            <span className='ml-1 font-body-md font-normal text-foreground-muted-light'>
              {t('settings.accountBadge')}
            </span>
          </h1>
          <div className='flex flex-wrap items-center gap-2'>
            <RefreshButton
              spinning={profile.isFetching}
              label={t('common.refresh')}
              onClick={() => void profile.refetch()}
            />
            <span className='rounded-full bg-surface-container px-2 py-0.5 font-label-sm text-on-surface-variant'>
              {profile.isPending
                ? t('common.loading')
                : t('settings.readonlySecureMode')}
            </span>
          </div>
        </div>
        <p className='font-body-md text-foreground-muted-light'>
          {t('settings.accountDescLong')}
        </p>
        <div className='mt-space-md h-px w-full bg-surface-container' />
      </div>

      {profile.error ? (
        <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-4 py-3 font-body-sm text-amber-900'>
          <span>{t('common.error')}</span>
          <Button
            size='sm'
            variant='outline'
            onClick={() => void profile.refetch()}
          >
            {t('common.retry')}
          </Button>
        </div>
      ) : null}

      <div className='flex flex-col gap-space-lg rounded-xl bg-surface-container-low p-space-lg sm:flex-row sm:items-center'>
        <div className='relative shrink-0'>
          {avatar ? (
            <img
              src={avatar}
              alt=''
              className='h-16 w-16 rounded-full object-cover shadow-sm'
            />
          ) : (
            <span className='flex h-16 w-16 items-center justify-center rounded-full bg-secondary-fixed font-headline-md text-on-secondary-fixed'>
              {displayName.slice(0, 1)}
            </span>
          )}
        </div>
        <div className='min-w-0 flex-1 space-y-1.5'>
          <div className='flex flex-wrap items-center gap-space-sm'>
            <span className='font-headline-md font-semibold tracking-tight text-on-surface'>
              {displayName}
            </span>
            {roles[0] ? (
              <span className='inline-flex items-center gap-1 rounded bg-secondary-fixed px-2 py-0.5 font-label-sm font-medium text-on-secondary-fixed'>
                <MaterialIcon name='shield_person' size={13} />
                {roles[0]}
              </span>
            ) : null}
            <span className='inline-flex items-center gap-1 rounded-full bg-status-success-bg-light px-2 py-0.5 font-label-sm font-medium text-status-success'>
              <span className='size-1.5 rounded-full bg-status-success' />
              {statusLabel}
            </span>
          </div>
          <div className='flex flex-wrap items-center gap-space-md font-code-sm text-foreground-muted-light'>
            <span className='inline-flex items-center gap-1'>
              <span className='font-label-sm font-sans font-normal text-on-surface-variant'>
                {t('settings.identityCode')}:
              </span>
              <span className='text-on-surface'>
                {profile.data?.userCode || t('common.dash')}
              </span>
            </span>
            <span className='size-1 rounded-full bg-outline-variant' />
            <span className='inline-flex items-center gap-1'>
              <span className='font-label-sm font-sans font-normal text-on-surface-variant'>
                {t('settings.identityUsername')}:
              </span>
              <span className='font-sans text-on-surface'>
                {profile.data?.username || t('common.dash')}
              </span>
            </span>
          </div>
        </div>
      </div>

      <section className='space-y-space-lg'>
        <div>
          <h2 className='font-headline-sm text-on-surface'>
            {t('settings.profileSection')}
          </h2>
          <p className='font-body-sm text-foreground-muted-light'>
            {t('settings.profileHint')}
          </p>
        </div>

        <div className='flex flex-col gap-2'>
          <label
            className='block font-label-md text-on-surface'
            htmlFor='nickname'
          >
            {t('settings.nickname')}{' '}
            <span className='text-status-destructive'>*</span>
          </label>
          <Input
            id='nickname'
            maxLength={64}
            className='h-9 bg-transparent'
            value={nickname}
            onChange={(event) =>
              setForm({
                source,
                nickname: event.target.value,
                avatar,
                dirty: true,
              })
            }
          />
          <p className='font-label-sm text-foreground-muted-light'>
            {t('settings.nicknameHintLong')} ({nickname.length}/64)
          </p>
        </div>

        <div className='space-y-2'>
          <div className='font-label-md text-on-surface'>
            {t('settings.avatar')}
          </div>
          <div className='flex flex-col items-start gap-space-lg rounded-xl bg-surface-container-low p-space-md sm:flex-row sm:items-center'>
            <div className='relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-container-high shadow-sm'>
              {avatar ? (
                <img
                  src={avatar}
                  alt=''
                  className='h-full w-full object-cover'
                />
              ) : (
                <span className='font-headline-md font-semibold text-on-secondary-fixed'>
                  {displayName.slice(0, 2)}
                </span>
              )}
            </div>
            <div className='flex-1 space-y-2'>
              <div className='flex flex-wrap items-center gap-space-sm'>
                <input
                  ref={fileRef}
                  type='file'
                  accept={accept.join(',')}
                  className='hidden'
                  onChange={(event) => pickFile(event.target.files?.[0])}
                />
                <Button
                  type='button'
                  size='sm'
                  className='bg-secondary text-on-secondary'
                  onClick={() => fileRef.current?.click()}
                >
                  <MaterialIcon name='upload' size={16} />
                  {t('settings.selectNewImage')}
                </Button>
                <Button
                  type='button'
                  size='sm'
                  variant='secondary'
                  onClick={() => {
                    setForm({
                      source,
                      nickname,
                      avatar: undefined,
                      dirty: true,
                    })
                    setPendingUpload(false)
                  }}
                >
                  {t('settings.removeAvatar')}
                </Button>
              </div>
              <p className='font-label-sm text-foreground-muted-light'>
                {t('settings.avatarSpec')}
              </p>
              <p className='font-body-sm text-foreground-muted-light'>
                {t('settings.avatarHintDesign')}
              </p>
            </div>
          </div>
        </div>

        <div className='flex flex-wrap items-center gap-space-sm'>
          <Button
            isLoading={save.isPending}
            disabled={!profile.data || !nickname.trim()}
            onClick={() => {
              if (pendingUpload) {
                // 本地预览视为已确认，直接保存 data URL / url
              }
              save.mutate()
            }}
          >
            <MaterialIcon name='check' size={16} />
            {t('settings.saveProfile')}
          </Button>
          <Button
            variant='outline'
            onClick={() => {
              setForm({
                source,
                nickname: profile.data?.nickname ?? '',
                avatar: profile.data?.avatarUrl,
                dirty: false,
              })
              setPendingUpload(false)
            }}
          >
            {t('settings.resetForm')}
          </Button>
          {savedFlash ? (
            <span className='inline-flex items-center gap-1 font-label-sm text-status-success'>
              <MaterialIcon name='check_circle' size={16} />
              {t('settings.profileSynced')}
            </span>
          ) : null}
        </div>
      </section>

      <section className='space-y-space-md'>
        <div className='flex items-start justify-between gap-2'>
          <div>
            <h2 className='font-headline-sm text-on-surface'>
              {t('settings.basicInfo')}
            </h2>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('settings.basicInfoHint')}
            </p>
          </div>
          <span className='inline-flex items-center gap-1 rounded bg-surface-subtle-light px-2 py-0.5 font-label-sm text-foreground-muted-light'>
            <MaterialIcon name='lock' size={14} />
            {t('settings.systemLocked')}
          </span>
        </div>
        <div className='grid gap-space-md sm:grid-cols-2'>
          <ReadCard
            icon='fingerprint'
            label={t('settings.userCode')}
            value={profile.data?.userCode}
            hint={t('settings.basicInfoUserCodeHint')}
            onCopy={
              profile.data?.userCode
                ? () => {
                    void navigator.clipboard.writeText(
                      profile.data?.userCode ?? ''
                    )
                    toast.success(t('common.copied'))
                  }
                : undefined
            }
          />
          <ReadCard
            icon='alternate_email'
            label={t('settings.username')}
            value={profile.data?.username}
            badge={t('settings.usernameImmutable')}
            hint={t('settings.basicInfoUsernameHint')}
          />
          <ReadCard
            icon='verified_user'
            label={t('settings.status')}
            value={
              enabled ? t('settings.statusActiveTag') : t('common.disabled')
            }
            tone={enabled ? 'success' : 'muted'}
            hint={t('settings.basicInfoStatusHint')}
          />
          <ReadCard
            icon='calendar_today'
            label={t('settings.createdAt')}
            value={
              profile.data?.createTime
                ? `${formatDateTime(profile.data.createTime, appearance.locale)} (CST)`
                : undefined
            }
            hint={t('settings.basicInfoCreatedHint')}
          />
        </div>
      </section>

      <section className='space-y-space-sm'>
        <div>
          <h2 className='font-headline-sm text-on-surface'>
            {t('settings.boundAccounts')}
          </h2>
          <p className='font-body-sm text-foreground-muted-light'>
            {t('settings.boundHint')}
          </p>
        </div>
        {profile.isPending ? (
          <p className='font-body-sm text-muted-foreground'>
            {t('common.loading')}
          </p>
        ) : accounts.length === 0 ? (
          <EmptyPanel
            dense
            icon='link'
            title={t('common.empty')}
            description={t('settings.boundHint')}
          />
        ) : (
          <div className='overflow-hidden rounded-xl border border-border-light'>
            <div className='grid grid-cols-4 gap-2 bg-surface-container-low px-3 py-2 font-label-sm text-foreground-muted-light'>
              <span>{t('settings.accountType')}</span>
              <span>{t('settings.accountId')}</span>
              <span>{t('settings.platform')}</span>
              <span>{t('common.status')}</span>
            </div>
            {accounts.map((account) => (
              <div
                key={`${account.accountType}-${account.accountIdentifier}`}
                className='grid grid-cols-4 gap-2 border-t border-border-light px-3 py-2.5 font-body-sm'
              >
                <span className='inline-flex items-center gap-1'>
                  <MaterialIcon name='badge' size={16} />
                  {account.accountType}
                </span>
                <span className='truncate'>{account.accountIdentifier}</span>
                <span className='truncate text-foreground-muted-light'>
                  {account.oauthProvider ?? t('common.dash')}
                </span>
                <span>
                  {account.status === 1
                    ? t('common.enabled')
                    : t('common.disabled')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className='space-y-space-sm'>
        <div>
          <h2 className='font-headline-sm text-on-surface'>
            {t('settings.roles')}
          </h2>
          <p className='font-body-sm text-foreground-muted-light'>
            {t('settings.rolesHint')}
          </p>
        </div>
        {roles.length === 0 ? (
          <EmptyPanel
            dense
            icon='badge'
            title={t('common.empty')}
            description={t('settings.rolesHint')}
          />
        ) : (
          <>
            <div className='flex flex-wrap gap-2'>
              {roles.map((role, index) => (
                <Badge key={role} tone={index === 0 ? 'warning' : 'brand'}>
                  {role}
                </Badge>
              ))}
            </div>
            <p className='inline-flex items-center gap-1 font-body-sm text-foreground-muted-light'>
              <MaterialIcon name='admin_panel_settings' size={16} />
              {t('settings.rolesLockedHint')}
            </p>
          </>
        )}
      </section>
    </div>
  )
}

function ReadCard({
  icon,
  label,
  value,
  hint,
  badge,
  tone,
  onCopy,
}: {
  icon: string
  label: string
  value?: string
  hint?: string
  badge?: string
  tone?: 'success' | 'muted'
  onCopy?: () => void
}) {
  return (
    <div className='rounded-xl bg-surface-container-low p-space-md'>
      <div className='mb-2 flex items-center gap-2 text-foreground-muted-light'>
        <MaterialIcon name={icon} size={18} />
        <span className='font-label-sm'>{label}</span>
        {badge ? (
          <span className='ml-auto rounded bg-surface-subtle-light px-1.5 py-0.5 font-label-sm'>
            {badge}
          </span>
        ) : null}
      </div>
      <div className='flex items-center gap-2 font-body-md-medium text-on-surface'>
        <span
          className={cn(
            tone === 'success' && 'text-status-success',
            'inline-flex items-center gap-1.5'
          )}
        >
          {tone === 'success' ? (
            <span className='size-1.5 rounded-full bg-status-success' />
          ) : null}
          {value || '—'}
        </span>
        {onCopy ? (
          <button
            type='button'
            className='text-foreground-muted-light hover:text-on-surface'
            onClick={onCopy}
          >
            <MaterialIcon name='content_copy' size={14} />
          </button>
        ) : null}
      </div>
      {hint ? (
        <p className='mt-1 font-body-sm text-foreground-muted-light'>{hint}</p>
      ) : null}
    </div>
  )
}
