import { useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import type { User } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { usersApi } from '@/api/system'
import { isPasswordAcceptable } from '@/lib/password'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AvatarUploader } from '@/components/business/avatar-uploader'
import { MaterialIcon } from '@/components/business/material-icon'
import { PasswordComposer } from '@/components/business/password-composer'

const usernamePattern = /^[a-z0-9._-]+$/

function emptyUser(): User {
  return {
    id: '',
    code: '',
    name: '',
    username: '',
    phone: '',
    department: '',
    departmentIds: [],
    positionBindings: [],
    role: '',
    roleCodes: [],
    roleNames: [],
    protected: false,
    enabled: true,
    createdAt: '',
  }
}

function positionsForDepartment<T extends { departmentId?: string }>(
  items: T[],
  departmentId?: string
) {
  if (!departmentId) return items.filter((item) => !item.departmentId)
  return items.filter(
    (item) => !item.departmentId || item.departmentId === departmentId
  )
}

export function UserFormDialog({
  existing,
  departments,
  positions,
  demoOrg,
  onClose,
  onSaved,
}: {
  existing?: User
  departments: { id: string; name: string }[]
  positions: { id: string; name: string; departmentId?: string }[]
  demoOrg?: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<User>(existing ?? emptyUser())
  const [password, setPassword] = useState('')
  const [avatarPending, setAvatarPending] = useState(false)
  const creating = !existing
  const save = useMutation({
    mutationFn: () => usersApi.save(draft, existing, password || undefined),
    onSuccess: onSaved,
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  const positionOptions = positionsForDepartment(positions, draft.departmentId)
  const username = draft.username.trim()
  const usernameOk = usernamePattern.test(username) && username.length >= 3
  const passwordOk = !creating || isPasswordAcceptable(password)
  const nicknameOk = draft.name.trim().length > 0
  const canSubmit =
    !avatarPending &&
    usernameOk &&
    passwordOk &&
    nicknameOk &&
    (!creating || Boolean(password))

  function resetForm() {
    setDraft(existing ?? emptyUser())
    setPassword('')
    setAvatarPending(false)
  }

  const usernameStatus = useMemo(() => {
    if (!creating) return null
    if (!username) return { ok: false, text: t('users.usernameEmpty') }
    if (!usernameOk) return { ok: false, text: t('users.usernameInvalid') }
    return { ok: true, text: t('users.usernameValid') }
  }, [creating, t, username, usernameOk])

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/40 p-4 backdrop-blur-sm'>
      <button
        type='button'
        className='absolute inset-0'
        aria-label={t('common.cancel')}
        onClick={onClose}
      />
      <div className='relative flex max-h-[90vh] w-full max-w-145 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl'>
        <div className='flex items-start justify-between px-6 pt-6 pb-4'>
          <div className='flex flex-col gap-1 pr-4'>
            <div className='flex items-center gap-2'>
              <span className='h-2.5 w-2.5 rounded-full bg-secondary' />
              <h2 className='text-lg font-semibold tracking-tight'>
                {creating ? t('users.createTitle') : t('users.edit')}
              </h2>
              {creating ? (
                <span className='rounded bg-secondary/10 px-2 py-0.5 text-xs font-medium text-secondary'>
                  {t('users.systemAccount')}
                </span>
              ) : null}
            </div>
            <p className='text-sm leading-snug text-muted-foreground'>
              {creating ? (
                <>
                  {t('users.createHintPrefix')}{' '}
                  <code className='rounded bg-muted px-1 py-0.5 font-mono text-xs text-secondary'>
                    USER
                  </code>{' '}
                  {t('users.createHintSuffix')}
                </>
              ) : (
                t('users.editHint')
              )}
            </p>
          </div>
          <button
            type='button'
            className='rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground'
            onClick={onClose}
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='flex-1 space-y-4 overflow-y-auto px-6 py-2'>
          <Field
            label={t('users.username')}
            required
            trailing={
              usernameStatus ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 text-xs',
                    usernameStatus.ok
                      ? 'text-status-success'
                      : 'text-muted-foreground'
                  )}
                >
                  <MaterialIcon
                    name={usernameStatus.ok ? 'check_circle' : 'info'}
                    size={14}
                  />
                  {usernameStatus.text}
                </span>
              ) : null
            }
          >
            <div className='relative'>
              <Input
                value={draft.username}
                disabled={Boolean(existing)}
                placeholder={t('users.usernamePlaceholder')}
                className='pr-16'
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    username: event.target.value.toLowerCase(),
                  }))
                }
              />
              <span className='pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-xs text-muted-foreground'>
                {t('users.uniqueId')}
              </span>
            </div>
            <Hint icon='info'>{t('users.usernameRule')}</Hint>
          </Field>

          {creating ? (
            <Field
              label={t('users.initialPassword')}
              required
              trailing={
                <span className='text-xs text-muted-foreground'>
                  {t('users.passwordHint')}
                </span>
              }
            >
              <PasswordComposer value={password} onChange={setPassword} />
            </Field>
          ) : null}

          <Field label={t('users.nickname')} required>
            <Input
              value={draft.name}
              maxLength={64}
              placeholder={t('users.nicknamePlaceholder')}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
            />
            <Hint icon='badge'>{t('users.nicknameHint')}</Hint>
          </Field>

          <div className='space-y-2 rounded-lg bg-secondary/5 p-3.5'>
            <div className='flex items-center justify-between'>
              <Label>{t('users.avatar')}</Label>
              <span className='text-xs text-muted-foreground'>
                {t('users.avatarSpecTag')}
              </span>
            </div>
            <AvatarUploader
              value={draft.avatarUrl}
              name={draft.name || draft.username}
              pending={avatarPending}
              onPendingChange={setAvatarPending}
              onChange={(url) =>
                setDraft((current) => ({ ...current, avatarUrl: url }))
              }
            />
            <Hint icon='notification_important' tone='warning'>
              {t('users.avatarPendingHint')}
            </Hint>
          </div>

          <Field
            label={t('users.phone')}
            trailing={
              <span className='text-xs text-muted-foreground'>
                {t('users.phoneOptional')}
              </span>
            }
          >
            <div className='flex overflow-hidden rounded-lg border border-input bg-background'>
              <span className='flex items-center border-r border-input bg-muted/50 px-3 font-mono text-sm text-muted-foreground'>
                +86
              </span>
              <Input
                value={draft.phone}
                placeholder='13800000000'
                className='border-0 shadow-none focus-visible:ring-0'
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    phone: event.target.value
                      .replace(/[^\d]/g, '')
                      .slice(0, 11),
                  }))
                }
              />
            </div>
            <Hint icon='sms'>{t('users.phoneHint')}</Hint>
          </Field>

          <Field
            label={t('users.department')}
            trailing={
              <span className='text-xs text-secondary'>
                {t('users.deptLinked')}
              </span>
            }
          >
            <Select
              value={draft.departmentId ?? '__none__'}
              onValueChange={(value) => {
                const nextDepartmentId =
                  value === '__none__' ? undefined : value
                setDraft((current) => {
                  const nextOptions = positionsForDepartment(
                    positions,
                    nextDepartmentId
                  )
                  const stillValid = nextOptions.some(
                    (item) => item.id === current.positionId
                  )
                  return {
                    ...current,
                    departmentId: nextDepartmentId,
                    department:
                      departments.find((item) => item.id === nextDepartmentId)
                        ?.name ?? '',
                    positionId: stillValid ? current.positionId : undefined,
                    jobTitle: stillValid ? current.jobTitle : undefined,
                    positionBindings: stillValid
                      ? current.positionBindings
                      : [],
                  }
                })
              }}
            >
              <SelectTrigger className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='__none__'>{t('users.unbound')}</SelectItem>
                {departments.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {demoOrg ? (
              <Hint icon='warning' tone='warning'>
                {t('users.demoOrgHint')}
              </Hint>
            ) : (
              <Hint icon='account_tree'>{t('users.deptHint')}</Hint>
            )}
          </Field>

          <Field
            label={t('users.position')}
            trailing={
              <span className='inline-flex items-center gap-0.5 text-xs text-status-info'>
                <MaterialIcon name='sync' size={12} />
                {t('users.positionSynced')}
              </span>
            }
          >
            <Select
              value={draft.positionId ?? '__none__'}
              onValueChange={(value) => {
                const selected =
                  value === '__none__'
                    ? undefined
                    : positions.find((item) => item.id === value)
                setDraft((current) => ({
                  ...current,
                  positionId: selected?.id,
                  jobTitle: selected?.name,
                  positionBindings: selected
                    ? [
                        {
                          positionId: selected.id,
                          departmentId:
                            selected.departmentId ?? current.departmentId,
                        },
                      ]
                    : [],
                }))
              }}
            >
              <SelectTrigger className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='__none__'>
                  {t('users.noPositions')}
                </SelectItem>
                {positionOptions.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Hint icon='change_circle'>{t('users.positionHint')}</Hint>
          </Field>

          {creating ? (
            <div className='flex items-start gap-3 rounded-lg bg-status-info/10 p-3.5 text-foreground'>
              <MaterialIcon
                name='verified_user'
                size={20}
                className='mt-0.5 text-status-info'
              />
              <div className='space-y-1'>
                <h4 className='text-sm font-semibold text-status-info'>
                  {t('users.defaultRoleTitle')}
                </h4>
                <p className='text-sm leading-relaxed text-muted-foreground'>
                  {t('users.defaultRole')}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className='flex items-center justify-between bg-muted/70 px-6 py-3.5 backdrop-blur-sm'>
          <Button type='button' variant='ghost' onClick={resetForm}>
            <MaterialIcon name='restart_alt' size={16} />
            {t('users.resetForm')}
          </Button>
          <div className='flex items-center gap-2.5'>
            <Button variant='outline' onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              isLoading={save.isPending}
              disabled={!canSubmit}
              onClick={() => save.mutate()}
            >
              <MaterialIcon name='check' size={18} />
              {creating ? t('users.createSubmit') : t('common.save')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({
  label,
  required,
  trailing,
  children,
}: {
  label: string
  required?: boolean
  trailing?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className='flex flex-col gap-2'>
      <div className='flex items-center justify-between gap-3'>
        <Label className='flex items-center gap-1'>
          {label}
          {required ? <span className='text-destructive'>*</span> : null}
        </Label>
        {trailing}
      </div>
      {children}
    </div>
  )
}

function Hint({
  icon,
  children,
  tone,
}: {
  icon: string
  children: React.ReactNode
  tone?: 'warning'
}) {
  return (
    <p
      className={cn(
        'mt-0.5 flex items-center gap-1 text-xs',
        tone === 'warning' ? 'text-status-warning' : 'text-muted-foreground'
      )}
    >
      <MaterialIcon name={icon} size={14} />
      <span>{children}</span>
    </p>
  )
}
