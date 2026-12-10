import { useMemo, useState } from 'react'
import type { User } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MaterialIcon } from '@/components/business/material-icon'
import { UserIdentity } from '@/components/business/user-identity'
import { toUserIdentity } from '@/components/business/user-identity-data'

type ActionMode = 'disable' | 'enable' | 'delete'

const REASON_OPTIONS = [
  { value: 'resign', labelKey: 'users.reasonResign' },
  { value: 'compliance', labelKey: 'users.reasonCompliance' },
  { value: 'violation', labelKey: 'users.reasonViolation' },
  { value: 'duplicate', labelKey: 'users.reasonDuplicate' },
  { value: 'reactivate', labelKey: 'users.reasonReactivate' },
] as const

export function UserSecurityDialog({
  user,
  initialMode,
  pending,
  onClose,
  onDisable,
  onEnable,
  onDelete,
}: {
  user: User
  initialMode: ActionMode
  pending?: boolean
  onClose: () => void
  onDisable: () => void
  onEnable: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<ActionMode>(initialMode)
  const [reasonCategory, setReasonCategory] = useState(
    initialMode === 'enable' ? 'reactivate' : 'resign'
  )
  const [reasonText, setReasonText] = useState('')
  const [transferTo, setTransferTo] = useState('')
  const [challenge, setChallenge] = useState('')
  const auditId = useMemo(() => `AUDIT-REQ-${String(Date.now()).slice(-6)}`, [])

  const isDelete = mode === 'delete'
  const isEnable = mode === 'enable'
  const reasonOk = reasonText.trim().length >= 5
  const transferOk = isEnable || transferTo.trim().length >= 2
  const challengeOk =
    !isDelete || challenge.trim() === (user.username || user.code)
  const canSubmit = reasonOk && transferOk && challengeOk && !pending

  function submit() {
    if (!canSubmit) return
    if (mode === 'disable') onDisable()
    else if (mode === 'enable') onEnable()
    else onDelete()
  }

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm'>
      <button
        type='button'
        className='absolute inset-0'
        aria-label={t('common.cancel')}
        onClick={onClose}
      />
      <div className='relative flex max-h-[90vh] w-full max-w-145 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl'>
        <div
          className={cn(
            'h-1.5 w-full transition-colors',
            isDelete
              ? 'bg-status-destructive'
              : isEnable
                ? 'bg-status-success'
                : 'bg-status-warning'
          )}
        />

        <div className='flex items-start justify-between px-6 pt-6 pb-2'>
          <div className='flex items-start gap-4'>
            <div
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                isDelete
                  ? 'bg-status-destructive/10 text-status-destructive'
                  : isEnable
                    ? 'bg-status-success/10 text-status-success'
                    : 'bg-status-warning/10 text-status-warning'
              )}
            >
              <MaterialIcon
                name={
                  isDelete
                    ? 'delete_forever'
                    : isEnable
                      ? 'lock_open'
                      : 'gpp_maybe'
                }
                size={24}
              />
            </div>
            <div>
              <div className='flex flex-wrap items-center gap-2'>
                <h2 className='text-lg font-semibold'>
                  {isDelete
                    ? t('users.securityDeleteTitle')
                    : isEnable
                      ? t('users.securityEnableTitle')
                      : t('users.securityDisableTitle')}
                </h2>
                <span
                  className={cn(
                    'rounded px-2 py-0.5 text-xs font-medium',
                    isDelete
                      ? 'bg-status-destructive/10 text-status-destructive'
                      : isEnable
                        ? 'bg-status-success/10 text-status-success'
                        : 'bg-status-warning/10 text-status-warning'
                  )}
                >
                  {isDelete
                    ? t('users.riskCritical')
                    : isEnable
                      ? t('users.riskLow')
                      : t('users.riskMedium')}
                </span>
              </div>
              <p className='mt-0.5 text-sm text-muted-foreground'>
                {isEnable
                  ? t('users.securityEnableHint')
                  : t('users.securityDisableHint')}
              </p>
            </div>
          </div>
          <button
            type='button'
            className='rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground'
            onClick={onClose}
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='max-h-[70vh] space-y-4 overflow-y-auto px-6 py-2'>
          <div className='flex items-center justify-between rounded-xl bg-muted/60 p-4'>
            <div className='flex min-w-0 items-center gap-4'>
              <div className='relative'>
                <UserIdentity
                  size='lg'
                  user={toUserIdentity(user)}
                  showUsername
                  emptyMeta={t('users.noDepartment')}
                  avatarClassName='size-12 text-base ring-2 ring-border'
                />
                <span
                  className={cn(
                    'absolute bottom-0 left-9 h-3.5 w-3.5 rounded-full ring-2 ring-card',
                    user.enabled ? 'bg-status-success' : 'bg-muted-foreground'
                  )}
                />
              </div>
            </div>
            <span
              className={cn(
                'rounded px-2 py-1 text-xs font-medium',
                user.enabled
                  ? 'bg-status-success/10 text-status-success'
                  : 'bg-muted text-muted-foreground'
              )}
            >
              {user.enabled ? t('common.enabled') : t('common.disabled')}
            </span>
          </div>

          {!isEnable ? (
            <div className='space-y-1'>
              <label className='text-xs text-muted-foreground'>
                {t('users.actionType')}
              </label>
              <div className='grid grid-cols-2 gap-2 rounded-xl bg-muted p-1'>
                <button
                  type='button'
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm transition-all',
                    mode === 'disable'
                      ? 'bg-card font-medium text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  onClick={() => setMode('disable')}
                >
                  <MaterialIcon
                    name='pause_circle'
                    size={18}
                    className='text-status-warning'
                  />
                  {t('users.disableRecommended')}
                </button>
                <button
                  type='button'
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm transition-all',
                    mode === 'delete'
                      ? 'bg-status-destructive font-medium text-white shadow-sm'
                      : 'text-muted-foreground hover:text-status-destructive'
                  )}
                  onClick={() => setMode('delete')}
                >
                  <MaterialIcon name='delete_forever' size={18} />
                  {t('users.deleteIrreversible')}
                </button>
              </div>
            </div>
          ) : null}

          <div className='space-y-2'>
            <div className='flex items-center justify-between text-xs text-muted-foreground'>
              <span className='inline-flex items-center gap-1 font-medium'>
                <MaterialIcon name='analytics' size={14} />
                {t('users.impactTitle')}
              </span>
              <span className='font-medium text-status-destructive'>
                {t('users.impactCount', { count: 3 })}
              </span>
            </div>
            <ImpactRow
              icon='pending_actions'
              tone='warning'
              title={t('users.impactWorkflow')}
              badge={t('users.impactWorkflowBadge')}
              desc={t('users.impactWorkflowDesc')}
            />
            <ImpactRow
              icon='devices_fold'
              tone='info'
              title={t('users.impactSession')}
              badge={t('users.impactSessionBadge')}
              desc={
                isEnable
                  ? t('users.impactSessionEnableDesc')
                  : t('users.impactSessionDesc')
              }
            />
            <ImpactRow
              icon='verified_user'
              title={t('users.impactCompliance')}
              badge='SOC2 / ISO27001'
              desc={
                isDelete
                  ? t('users.impactComplianceDelete')
                  : isEnable
                    ? t('users.impactComplianceEnable')
                    : t('users.impactComplianceDisable')
              }
            />
          </div>

          <div className='space-y-3 pt-1'>
            <div>
              <label className='mb-1.5 block text-xs font-medium'>
                <span className='mr-0.5 text-destructive'>*</span>
                {t('users.reasonLabel')}
              </label>
              <div className='grid grid-cols-3 gap-2'>
                <Select
                  value={reasonCategory}
                  onValueChange={setReasonCategory}
                >
                  <SelectTrigger className='col-span-1'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REASON_OPTIONS.filter((item) =>
                      isEnable
                        ? item.value === 'reactivate'
                        : item.value !== 'reactivate'
                    ).map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {t(item.labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  className='col-span-2'
                  value={reasonText}
                  placeholder={t('users.reasonPlaceholder')}
                  onChange={(event) => setReasonText(event.target.value)}
                />
              </div>
            </div>

            {!isEnable ? (
              <div>
                <label className='mb-1.5 block text-xs font-medium'>
                  <span className='mr-0.5 text-destructive'>*</span>
                  {t('users.transferLabel')}
                </label>
                <div className='relative'>
                  <MaterialIcon
                    name='person_search'
                    size={18}
                    className='absolute top-2.5 left-3 text-muted-foreground'
                  />
                  <Input
                    className='pl-9'
                    value={transferTo}
                    placeholder={t('users.transferPlaceholder')}
                    onChange={(event) => setTransferTo(event.target.value)}
                  />
                </div>
              </div>
            ) : null}

            {isDelete ? (
              <div className='space-y-2 rounded-xl bg-status-destructive/10 p-3.5'>
                <div className='flex items-center gap-1.5 text-status-destructive'>
                  <MaterialIcon name='warning' size={18} />
                  <span className='text-sm font-medium'>
                    {t('users.deleteChallengeTitle')}
                  </span>
                </div>
                <p className='text-sm text-foreground'>
                  {t('users.deleteChallengeDesc', {
                    name: user.name || user.username,
                    username: user.username || user.code,
                  })}
                </p>
                <Input
                  value={challenge}
                  placeholder={t('users.deleteChallengePlaceholder', {
                    username: user.username || user.code,
                  })}
                  onChange={(event) => setChallenge(event.target.value)}
                  className='font-mono ring-1 ring-status-destructive/40'
                />
              </div>
            ) : null}
          </div>
        </div>

        <div className='mt-2 flex flex-col gap-2 bg-muted/80 px-6 py-4'>
          <div className='flex items-center justify-between text-xs text-muted-foreground'>
            <span className='inline-flex items-center gap-1'>
              <MaterialIcon name='fingerprint' size={14} />
              {t('users.auditOperator')}
            </span>
            <span className='font-mono'>{auditId}</span>
          </div>
          <div className='flex items-center justify-between pt-1'>
            <Button variant='outline' onClick={onClose} disabled={pending}>
              {t('users.cancelAction')}
            </Button>
            <div className='flex items-center gap-2'>
              <Button variant='ghost' onClick={onClose} disabled={pending}>
                {t('users.evaluateLater')}
              </Button>
              <Button
                className={cn(
                  isDelete
                    ? 'bg-status-destructive text-white hover:bg-status-destructive/90'
                    : isEnable
                      ? 'bg-status-success text-white hover:bg-status-success/90'
                      : 'bg-status-warning text-white hover:bg-status-warning/90'
                )}
                disabled={!canSubmit}
                isLoading={pending}
                onClick={submit}
              >
                <MaterialIcon
                  name={
                    isDelete
                      ? 'delete_forever'
                      : isEnable
                        ? 'lock_open'
                        : 'lock'
                  }
                  size={18}
                />
                {isDelete
                  ? t('users.confirmDeleteAction')
                  : isEnable
                    ? t('users.confirmEnableAction')
                    : t('users.confirmDisableAction')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function ImpactRow({
  icon,
  title,
  badge,
  desc,
  tone,
}: {
  icon: string
  title: string
  badge: string
  desc: string
  tone?: 'warning' | 'info'
}) {
  return (
    <div className='flex items-start gap-2.5 rounded-lg bg-muted/50 p-2.5'>
      <MaterialIcon
        name={icon}
        size={18}
        className={cn(
          'mt-0.5 shrink-0',
          tone === 'warning'
            ? 'text-status-warning'
            : tone === 'info'
              ? 'text-status-info'
              : 'text-muted-foreground'
        )}
      />
      <div className='min-w-0 flex-1 text-sm'>
        <div className='flex items-center justify-between gap-2'>
          <span className='font-medium'>{title}</span>
          <span
            className={cn(
              'shrink-0 rounded px-1.5 py-0.5 text-[11px]',
              tone === 'warning'
                ? 'bg-status-warning/10 text-status-warning'
                : tone === 'info'
                  ? 'font-mono text-status-info'
                  : 'font-mono text-muted-foreground'
            )}
          >
            {badge}
          </span>
        </div>
        <p className='mt-0.5 text-muted-foreground'>{desc}</p>
      </div>
    </div>
  )
}
