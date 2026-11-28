import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Position } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { profileApi } from '@/api/system'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DemoMark } from '@/components/business/demo-mark'
import { MaterialIcon } from '@/components/business/material-icon'

const PRIVILEGE_CODES = [
  'git:master:write',
  'rbac:role:grant',
  'audit:log:export',
  'deploy:prod:approve',
] as const

const REASONS = ['org', 'sequence', 'archive', 'other'] as const

const FIELD =
  'h-9 w-full rounded-lg border-transparent bg-surface-subtle-light shadow-none focus-visible:border-transparent focus-visible:bg-surface-container-lowest focus-visible:ring-1 focus-visible:ring-secondary'

type DisposeMode = 'disable' | 'delete'

export function PositionDeleteDialog({
  position,
  peers,
  placement,
  disablePending,
  deletePending,
  onClose,
  onDisable,
  onDelete,
}: {
  position: Position
  peers: Position[]
  placement: string
  disablePending: boolean
  deletePending: boolean
  onClose: () => void
  onDisable: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<DisposeMode>('disable')
  const [typed, setTyped] = useState('')
  const [reason, setReason] = useState<(typeof REASONS)[number]>('org')
  const [handoverId, setHandoverId] = useState('__none__')
  const members = position.members ?? 0
  const blocked = members > 0
  const impact = useMemo(() => demoImpact(position.code || position.id), [
    position.code,
    position.id,
  ])
  const codeMatched =
    position.code.trim().length > 0 &&
    typed.trim().toUpperCase() === position.code.trim().toUpperCase()
  const pending = mode === 'delete' ? deletePending : disablePending
  const deleteLocked = mode === 'delete' && blocked
  const canSubmit = codeMatched && !deleteLocked && !pending
  const profileQuery = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.get(),
    staleTime: 60_000,
  })
  const operatorName =
    profileQuery.data?.roleCodes?.[0] ||
    profileQuery.data?.nickname ||
    profileQuery.data?.username ||
    '—'
  const operatorIp = profileQuery.data?.lastLoginIp || '—'
  const ticket = useMemo(() => auditTicket(position.id), [position.id])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(position.code)
      toast.success(t('positions.copied', { code: position.code }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('common.error'))
    }
  }

  function submit() {
    if (!canSubmit) return
    if (mode === 'delete') onDelete()
    else onDisable()
  }

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 sm:p-6'>
      <button
        type='button'
        className='absolute inset-0 bg-slate-900/40 backdrop-blur-sm'
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='position-dispose-title'
        className='relative my-auto flex max-h-[90vh] w-full max-w-[640px] flex-col overflow-hidden rounded-xl bg-surface-container-lowest shadow-xl'
      >
        <div className='flex items-start justify-between gap-4 bg-surface-container-lowest p-6 pb-4'>
          <div className='flex min-w-0 items-start gap-4'>
            <div className='mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-status-destructive-bg-light text-status-destructive'>
              <MaterialIcon name='gpp_maybe' size={24} />
            </div>
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-2'>
                <h2
                  id='position-dispose-title'
                  className='font-headline-md tracking-tight text-on-surface'
                >
                  {t('positions.disposeTitle')}
                </h2>
                <Badge
                  className={cn(
                    'gap-1 rounded-full px-2 py-0.5 font-label-sm font-normal',
                    blocked
                      ? 'bg-status-destructive-bg-light text-status-destructive'
                      : 'bg-status-info-bg-light text-status-info'
                  )}
                >
                  <span
                    className={cn(
                      'size-1.5 rounded-full',
                      blocked ? 'bg-status-destructive' : 'bg-status-info'
                    )}
                  />
                  {blocked
                    ? t('positions.disposeLevelBlocked')
                    : t('positions.disposeLevelClear')}
                </Badge>
              </div>
              <p className='mt-1 font-body-sm text-foreground-muted-light'>
                {t('positions.disposeSubtitle')}
              </p>
            </div>
          </div>
          <button
            type='button'
            className='rounded-lg p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='flex max-h-[74vh] flex-col gap-4 overflow-y-auto px-6 py-2'>
          <div className='flex flex-col gap-2 rounded-lg bg-surface-subtle-light p-4'>
            <div className='flex flex-col justify-between gap-2 sm:flex-row sm:items-center'>
              <div className='flex min-w-0 flex-wrap items-center gap-2'>
                <span className='font-headline-sm text-on-surface'>
                  {position.name}
                </span>
                <span className='rounded bg-surface-container px-2 py-0.5 font-label-sm text-on-secondary-fixed'>
                  {gradeLabel(position.grade, t)}
                </span>
              </div>
              <div className='flex items-center gap-1 rounded bg-surface-container-lowest px-2 py-1 font-code-sm text-foreground-muted-light'>
                <span>{position.code || t('common.dash')}</span>
                <button
                  type='button'
                  className='text-foreground-muted-light hover:text-on-surface'
                  title={t('positions.copyCode')}
                  aria-label={t('positions.copyCode')}
                  disabled={!position.code}
                  onClick={() => void copyCode()}
                >
                  <MaterialIcon name='content_copy' size={14} />
                </button>
              </div>
            </div>
            <div className='flex items-center gap-2 font-body-sm text-foreground-muted-light'>
              <MaterialIcon name='domain' size={16} />
              <span>{placement}</span>
            </div>
            <div className='grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3'>
              <div className='flex flex-col justify-between rounded-lg bg-surface-container-lowest p-2.5'>
                <span className='font-label-sm text-foreground-muted-light'>
                  {t('positions.disposeMembers')}
                </span>
                <div className='mt-1 flex items-baseline gap-1'>
                  <span
                    className={cn(
                      'font-headline-md',
                      blocked
                        ? 'text-status-warning'
                        : 'text-foreground-muted-light'
                    )}
                  >
                    {members}
                  </span>
                  <span className='font-label-sm text-on-surface'>
                    {t('positions.disposeMembersUnit')}
                  </span>
                </div>
                <span
                  className={cn(
                    'mt-0.5 font-code-sm',
                    blocked
                      ? 'text-status-warning'
                      : 'text-foreground-muted-light'
                  )}
                >
                  {blocked
                    ? t('positions.disposeMembersPending')
                    : t('positions.disposeMembersClear')}
                </span>
              </div>
              <div className='flex flex-col justify-between rounded-lg bg-surface-container-lowest p-2.5'>
                <span className='inline-flex flex-wrap items-center gap-1 font-label-sm text-foreground-muted-light'>
                  {t('positions.disposeFlows')}
                  <DemoMark />
                </span>
                <div className='mt-1 flex items-baseline gap-1'>
                  <span className='font-headline-md text-status-destructive'>
                    {impact.flows}
                  </span>
                  <span className='font-label-sm text-on-surface'>
                    {t('positions.disposeFlowsUnit')}
                  </span>
                </div>
                <span className='mt-0.5 font-code-sm text-foreground-muted-light'>
                  {t('positions.disposeFlowsHint')}
                </span>
              </div>
              <div className='flex flex-col justify-between rounded-lg bg-surface-container-lowest p-2.5'>
                <span className='inline-flex flex-wrap items-center gap-1 font-label-sm text-foreground-muted-light'>
                  {t('positions.disposePrivileges')}
                  <DemoMark />
                </span>
                <div className='mt-1 flex items-baseline gap-1'>
                  <span className='font-headline-md text-secondary'>
                    {impact.privileges}
                  </span>
                  <span className='font-label-sm text-on-surface'>
                    {t('positions.disposePrivilegesUnit')}
                  </span>
                </div>
                <span className='mt-0.5 truncate font-code-sm text-secondary'>
                  {impact.privilegeCode}
                </span>
              </div>
            </div>
          </div>

          <div className='flex flex-col gap-2'>
            {blocked ? (
              <div className='flex items-start gap-2 rounded-lg bg-status-destructive-bg-light p-2'>
                <MaterialIcon
                  name='cancel'
                  size={20}
                  className='mt-0.5 text-status-destructive'
                />
                <div className='flex flex-col gap-0.5'>
                  <div className='font-body-md-medium text-status-destructive'>
                    {t('positions.disposeBlockTitle', { count: members })}
                  </div>
                  <p className='font-body-sm text-on-surface'>
                    {t('positions.disposeBlockBody')}
                  </p>
                </div>
              </div>
            ) : (
              <div className='flex items-start gap-2 rounded-lg bg-status-success-bg-light p-2'>
                <MaterialIcon
                  name='check_circle'
                  size={20}
                  className='mt-0.5 text-status-success'
                />
                <div className='flex flex-col gap-0.5'>
                  <div className='font-body-md-medium text-status-success'>
                    {t('positions.disposeClearTitle')}
                  </div>
                  <p className='font-body-sm text-on-surface'>
                    {t('positions.disposeClearBody')}
                  </p>
                </div>
              </div>
            )}
            <div className='flex items-start gap-2 rounded-lg bg-status-warning-bg-light p-2'>
              <MaterialIcon
                name='warning'
                size={20}
                className='mt-0.5 text-status-warning'
              />
              <div className='flex flex-col gap-0.5'>
                <div className='font-body-md-medium text-status-warning'>
                  {t('positions.disposeFlowTitle', { count: impact.flows })}
                </div>
                <p className='font-body-sm text-on-surface'>
                  {t('positions.disposeFlowBody')}
                </p>
              </div>
            </div>
            <div className='flex items-start gap-2 rounded-lg bg-status-info-bg-light p-2'>
              <MaterialIcon
                name='lightbulb'
                size={20}
                className='mt-0.5 text-status-info'
              />
              <div className='flex flex-col gap-0.5'>
                <div className='font-body-md-medium text-status-info'>
                  {t('positions.disposeRecommendTitle')}
                </div>
                <p className='font-body-sm text-on-surface'>
                  {t('positions.disposeRecommendBody')}
                </p>
              </div>
            </div>
          </div>

          <div className='flex flex-col gap-2'>
            <Label className='font-label-md text-on-surface'>
              {t('positions.disposePlan')}
            </Label>
            <div
              role='radiogroup'
              aria-label={t('positions.disposePlan')}
              className='grid grid-cols-1 gap-2 sm:grid-cols-2'
            >
              <button
                type='button'
                role='radio'
                aria-checked={mode === 'disable'}
                className={cn(
                  'flex flex-col justify-between gap-2 rounded-lg p-4 text-left transition-colors',
                  mode === 'disable'
                    ? 'bg-secondary-fixed text-on-secondary-fixed shadow-sm'
                    : 'bg-surface-subtle-light text-on-surface hover:bg-surface-container-low'
                )}
                onClick={() => setMode('disable')}
              >
                <span className='flex items-center justify-between gap-2'>
                  <span className='inline-flex items-center gap-1.5 font-body-md-medium'>
                    <MaterialIcon
                      name='lock_clock'
                      size={20}
                      className='text-secondary'
                    />
                    {t('positions.disposeDisable')}
                  </span>
                  <MaterialIcon
                    name={
                      mode === 'disable'
                        ? 'check_circle'
                        : 'radio_button_unchecked'
                    }
                    size={18}
                    className={
                      mode === 'disable'
                        ? 'text-secondary'
                        : 'text-foreground-muted-light'
                    }
                  />
                </span>
                <span
                  className={cn(
                    'font-body-sm',
                    mode === 'disable'
                      ? 'text-on-secondary-fixed/90'
                      : 'text-foreground-muted-light'
                  )}
                >
                  {t('positions.disposeDisableBody')}
                </span>
                <span className='inline-flex self-start rounded bg-surface-container-lowest px-1.5 py-0.5 font-label-sm text-secondary'>
                  {t('positions.disposeRecommended')}
                </span>
              </button>
              <button
                type='button'
                role='radio'
                aria-checked={mode === 'delete'}
                className={cn(
                  'flex flex-col justify-between gap-2 rounded-lg p-4 text-left transition-colors',
                  mode === 'delete'
                    ? 'bg-status-destructive-bg-light text-status-destructive shadow-sm'
                    : 'bg-surface-subtle-light text-on-surface hover:bg-surface-container-low'
                )}
                onClick={() => setMode('delete')}
              >
                <span className='flex items-center justify-between gap-2'>
                  <span className='inline-flex items-center gap-1.5 font-body-md-medium'>
                    <MaterialIcon
                      name='delete_forever'
                      size={20}
                      className='text-status-destructive'
                    />
                    {t('positions.disposeForce')}
                  </span>
                  <MaterialIcon
                    name={
                      mode === 'delete'
                        ? 'check_circle'
                        : 'radio_button_unchecked'
                    }
                    size={18}
                    className={
                      mode === 'delete'
                        ? 'text-status-destructive'
                        : 'text-foreground-muted-light'
                    }
                  />
                </span>
                <span
                  className={cn(
                    'font-body-sm',
                    mode === 'delete'
                      ? 'text-status-destructive/90'
                      : 'text-foreground-muted-light'
                  )}
                >
                  {blocked
                    ? t('positions.disposeForceBody', { count: members })
                    : t('positions.disposeForceBodyClear')}
                </span>
                <span
                  className={cn(
                    'inline-flex self-start rounded px-1.5 py-0.5 font-label-sm',
                    blocked
                      ? 'bg-status-destructive-bg-light text-status-destructive'
                      : 'bg-status-warning-bg-light text-status-warning'
                  )}
                >
                  {blocked
                    ? t('positions.disposeNeedMove')
                    : t('positions.disposeIrreversible')}
                </span>
              </button>
            </div>
          </div>

          <div className='flex flex-col gap-3 pt-1'>
            <div className='flex flex-col gap-2'>
              <div className='flex items-center justify-between gap-2 font-label-md'>
                <span className='text-on-surface'>
                  {t('positions.disposeCodeLabel')}
                </span>
                <span className='font-code-sm text-foreground-muted-light'>
                  {t('positions.disposeCodeHint')}{' '}
                  <span className='font-body-md-medium text-on-surface select-all'>
                    {position.code}
                  </span>
                </span>
              </div>
              <div className='relative'>
                <Input
                  value={typed}
                  placeholder={t('positions.disposeCodePlaceholder')}
                  aria-label={t('positions.disposeCodeLabel')}
                  className={cn(FIELD, 'pr-9 font-code-sm')}
                  onChange={(event) => setTyped(event.target.value)}
                />
                {codeMatched ? (
                  <MaterialIcon
                    name='check'
                    size={20}
                    className='absolute top-2 right-2.5 text-status-success'
                  />
                ) : null}
              </div>
            </div>
            <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
              <div className='flex flex-col gap-2'>
                <Label className='font-label-md text-on-surface'>
                  {t('positions.disposeReason')}{' '}
                  <span className='text-status-destructive'>*</span>
                </Label>
                <Select
                  value={reason}
                  onValueChange={(value) =>
                    setReason(value as (typeof REASONS)[number])
                  }
                >
                  <SelectTrigger className={cn(FIELD, 'w-full font-body-sm')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position='popper'>
                    <SelectGroup>
                      {REASONS.map((item) => (
                        <SelectItem key={item} value={item}>
                          {t(
                            item === 'org'
                              ? 'positions.disposeReasonOrg'
                              : item === 'sequence'
                                ? 'positions.disposeReasonSequence'
                                : item === 'archive'
                                  ? 'positions.disposeReasonArchive'
                                  : 'positions.disposeReasonOther'
                          )}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <div className='flex flex-col gap-2'>
                <Label className='font-label-md text-on-surface'>
                  {t('positions.disposeHandover')}
                </Label>
                <Select value={handoverId} onValueChange={setHandoverId}>
                  <SelectTrigger className={cn(FIELD, 'w-full font-body-sm')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position='popper'>
                    <SelectGroup>
                      <SelectItem value='__none__'>
                        {t('positions.disposeHandoverNone')}
                      </SelectItem>
                      {peers.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name} ({item.code})
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className='font-label-sm text-foreground-muted-light'>
              {t('positions.disposeHandoverHint')}
            </p>
          </div>
        </div>

        <div className='flex flex-col justify-between gap-4 bg-surface-container-lowest p-6 pt-4 sm:flex-row sm:items-center'>
          <div className='flex items-center gap-2 text-foreground-muted-light'>
            <MaterialIcon name='verified_user' size={16} />
            <div className='flex flex-col font-code-sm'>
              <span className='text-on-surface'>
                {t('positions.disposeOperator', {
                  name: operatorName,
                  ip: operatorIp,
                })}
              </span>
              <span className='text-[11px] text-foreground-muted-light'>
                {t('positions.disposeTicket', { ticket })}
              </span>
            </div>
          </div>
          <div className='flex shrink-0 items-center justify-end gap-2'>
            <Button variant='secondary' disabled={pending} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              variant={mode === 'delete' ? 'destructive' : 'brand'}
              className='shadow-sm'
              disabled={!canSubmit}
              isLoading={pending}
              leftIcon={
                <MaterialIcon
                  name={
                    mode === 'disable'
                      ? 'lock_clock'
                      : deleteLocked
                        ? 'block'
                        : 'delete_forever'
                  }
                  size={18}
                />
              }
              onClick={submit}
            >
              {mode === 'disable'
                ? t('positions.disposeSubmitDisable')
                : deleteLocked
                  ? t('positions.disposeSubmitBlocked', { count: members })
                  : t('positions.disposeSubmitDelete')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function gradeLabel(
  grade: string | null | undefined,
  t: (key: string, options?: Record<string, unknown>) => string
) {
  if (!grade) return t('positions.disposeGradeNone')
  const series = grade.charAt(0)
  if (series === 'P') return t('positions.disposeGradeP', { grade })
  if (series === 'M') return t('positions.disposeGradeM', { grade })
  if (series === 'O') return t('positions.disposeGradeO', { grade })
  if (series === 'S') return t('positions.disposeGradeS', { grade })
  return t('positions.disposeGradePlain', { grade })
}

function demoImpact(seed: string) {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash + seed.charCodeAt(index) * (index + 3)) % 997
  }
  return {
    flows: (hash % 3) + 1,
    privileges: (hash % 4) + 1,
    privilegeCode: PRIVILEGE_CODES[hash % PRIVILEGE_CODES.length],
  }
}

function auditTicket(id: string) {
  const stamp = new Date()
  const month = String(stamp.getMonth() + 1).padStart(2, '0')
  const day = String(stamp.getDate()).padStart(2, '0')
  let hash = 0
  for (const char of id) hash = (hash * 33 + char.charCodeAt(0)) % 10000
  return `#POS-DIS-${stamp.getFullYear()}${month}${day}-${String(hash).padStart(4, '0')}`
}
