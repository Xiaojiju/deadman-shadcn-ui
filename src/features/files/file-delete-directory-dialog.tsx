import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { type FileDirectory } from '@/api/files'
import { profileApi } from '@/api/system'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { MaterialIcon } from '@/components/business/material-icon'

type AccessLevel = 'L1' | 'L2' | 'L3' | 'L4'

const LEVEL_PILL: Record<
  AccessLevel,
  { labelKey: string; className: string }
> = {
  L1: {
    labelKey: 'files.createFolderLevelL1',
    className: 'border-border bg-muted text-muted-foreground',
  },
  L2: {
    labelKey: 'files.createFolderLevelL2',
    className:
      'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  L3: {
    labelKey: 'files.createFolderLevelL3',
    className: 'border-primary/30 bg-primary/10 text-primary',
  },
  L4: {
    labelKey: 'files.createFolderLevelL4',
    className:
      'border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-200',
  },
}

function formatBytes(value: number) {
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 * 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function normalizeLevel(value?: string | null): AccessLevel {
  const upper = (value || 'L2').toUpperCase()
  if (upper === 'L5') return 'L4'
  if (upper === 'L1' || upper === 'L2' || upper === 'L3' || upper === 'L4') {
    return upper
  }
  return 'L2'
}

/**
 * 删除文件目录确认弹窗（Stitch 设计一比一还原）。
 */
export function FileDeleteDirectoryDialog({
  directory,
  directories,
  pending,
  onClose,
  onConfirm,
}: {
  directory: FileDirectory
  /** 全量目录，用于汇总子孙文件数/占用。 */
  directories: FileDirectory[]
  pending: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  const [typed, setTyped] = useState(directory.dirName)
  const [acknowledged, setAcknowledged] = useState(true)
  const nameMatched = typed.trim() === directory.dirName
  const canSubmit = nameMatched && acknowledged && !pending

  const profile = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.get(),
    staleTime: 60_000,
  })
  const operatorRole = profile.data?.roleCodes?.[0] || 'OPERATOR'

  const stats = useMemo(() => {
    const byParent = new Map<string, FileDirectory[]>()
    for (const item of directories) {
      const parentKey =
        item.parentId != null && String(item.parentId) !== ''
          ? String(item.parentId)
          : ''
      if (!parentKey) continue
      const list = byParent.get(parentKey) ?? []
      list.push(item)
      byParent.set(parentKey, list)
    }
    const subtree: FileDirectory[] = []
    const queue = [directory]
    const seen = new Set<string>()
    while (queue.length > 0) {
      const current = queue.shift()!
      const id = String(current.id)
      if (seen.has(id)) continue
      seen.add(id)
      subtree.push(current)
      for (const child of byParent.get(id) ?? []) {
        queue.push(child)
      }
    }
    const fileCount = subtree.reduce(
      (sum, item) => sum + (Number(item.fileCount) || 0),
      0
    )
    const totalSizeBytes = subtree.reduce(
      (sum, item) => sum + (Number(item.totalSizeBytes) || 0),
      0
    )
    const childDirectoryCount = Number(directory.childDirectoryCount) || 0
    return { fileCount, totalSizeBytes, childDirectoryCount }
  }, [directory, directories])

  const level = normalizeLevel(directory.effectiveLevel || directory.accessLevel)
  const pill = LEVEL_PILL[level]
  const pathText = (directory.pathLabel || `/ ${directory.dirName}`).replace(
    /\s+/g,
    ''
  )

  useEffect(() => {
    setTyped(directory.dirName)
    setAcknowledged(true)
  }, [directory.id, directory.dirName])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, pending])

  async function copyName() {
    try {
      await navigator.clipboard.writeText(directory.dirName)
      toast.success(t('files.deleteFolderCopied'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('common.error'))
    }
  }

  return (
    <div
      className='fixed inset-0 z-[60] flex items-center justify-center p-4'
      role='dialog'
      aria-modal='true'
      aria-labelledby='delete-folder-modal-title'
    >
      <button
        type='button'
        className='absolute inset-0 bg-foreground/20 backdrop-blur-[2px] dark:bg-black/50'
        aria-label={t('common.cancel')}
        disabled={pending}
        onClick={() => {
          if (!pending) onClose()
        }}
      />
      <div className='relative z-10 w-full max-w-lg overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl'>
        <div className='flex items-start justify-between border-b border-border p-6 pb-4'>
          <div className='flex items-start gap-3.5'>
            <div className='flex size-10 shrink-0 items-center justify-center rounded-full border border-red-500/30 bg-red-500/15 text-red-600 dark:text-red-300'>
              <MaterialIcon name='warning' size={22} />
            </div>
            <div>
              <h3
                id='delete-folder-modal-title'
                className='text-lg leading-tight font-semibold text-foreground'
              >
                {t('files.deleteFolderTitle')}
              </h3>
              <p className='mt-1 text-xs text-muted-foreground'>
                {t('files.deleteFolderSubtitle')}
              </p>
            </div>
          </div>
          <button
            type='button'
            aria-label={t('common.cancel')}
            disabled={pending}
            onClick={onClose}
            className='rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50'
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='flex flex-col gap-4 p-6'>
          <div className='flex flex-col gap-2.5 rounded-lg border border-border bg-muted/40 p-4'>
            <div className='flex items-center justify-between gap-2'>
              <div className='flex min-w-0 items-center gap-2'>
                <MaterialIcon
                  name='folder'
                  size={20}
                  className='shrink-0 text-amber-500'
                />
                <span className='truncate text-sm font-semibold text-foreground'>
                  {directory.dirName}
                </span>
              </div>
              <span
                className={cn(
                  'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
                  pill.className
                )}
              >
                {t(pill.labelKey)}
              </span>
            </div>
            <div className='flex items-center gap-1.5 font-code-sm text-xs text-muted-foreground'>
              <span>{t('files.deleteFolderPath')}</span>
              <span className='font-medium text-foreground'>{pathText}</span>
            </div>
            <div className='flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground'>
              <span>
                {t('files.deleteFolderFileCountPrefix')}{' '}
                <strong className='font-semibold text-foreground'>
                  {stats.fileCount}
                </strong>{' '}
                {t('files.deleteFolderFileCountSuffix')}
              </span>
              <span className='text-border'>|</span>
              <span>
                <strong className='font-semibold text-foreground'>
                  {stats.childDirectoryCount}
                </strong>{' '}
                {t('files.deleteFolderChildCount')}
              </span>
              <span className='text-border'>|</span>
              <span>
                {t('files.deleteFolderSizePrefix')}{' '}
                <strong className='font-semibold text-foreground'>
                  {formatBytes(stats.totalSizeBytes)}
                </strong>
              </span>
            </div>
          </div>

          <div className='flex flex-col gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:text-amber-100'>
            <div className='flex items-start gap-2'>
              <MaterialIcon
                name='error'
                size={16}
                className='mt-0.5 shrink-0 text-amber-700 dark:text-amber-300'
              />
              <div>
                <strong className='font-semibold'>
                  {t('files.deleteFolderImpactTitle')}
                </strong>
                {t('files.deleteFolderImpactBody', { count: stats.fileCount })}
              </div>
            </div>
            <div className='flex items-start gap-2'>
              <MaterialIcon
                name='gpp_maybe'
                size={16}
                className='mt-0.5 shrink-0 text-amber-700 dark:text-amber-300'
              />
              <div>
                <strong className='font-semibold'>
                  {t('files.deleteFolderIrreversibleTitle')}
                </strong>
                {t('files.deleteFolderIrreversibleBody')}
              </div>
            </div>
          </div>

          <div className='flex flex-col gap-2.5 pt-1'>
            <div className='flex items-center justify-between text-xs'>
              <label
                htmlFor='confirm-folder-name'
                className='font-medium text-foreground'
              >
                {t('files.deleteFolderConfirmLabel')}
              </label>
              <button
                type='button'
                onClick={() => void copyName()}
                className='inline-flex items-center gap-1 font-medium text-primary transition-colors hover:text-primary/80'
              >
                <MaterialIcon name='content_copy' size={14} />
                <span>{t('files.deleteFolderCopyName')}</span>
              </button>
            </div>
            <input
              id='confirm-folder-name'
              type='text'
              value={typed}
              disabled={pending}
              placeholder={t('files.deleteFolderConfirmPlaceholder', {
                name: directory.dirName,
              })}
              onChange={(event) => setTyped(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && canSubmit) onConfirm()
              }}
              className={cn(
                'h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm text-foreground transition-all outline-none placeholder:text-muted-foreground focus:border-red-500 focus:ring-1 focus:ring-red-500',
                nameMatched && typed.length > 0 && 'border-red-500'
              )}
            />
            <label className='flex cursor-pointer items-center gap-2 pt-0.5 select-none'>
              <Checkbox
                checked={acknowledged}
                disabled={pending}
                onCheckedChange={(value) => setAcknowledged(value === true)}
                className='border-border data-[state=checked]:border-red-600 data-[state=checked]:bg-red-600 data-[state=checked]:text-white'
              />
              <span className='text-xs text-muted-foreground'>
                {t('files.deleteFolderAck')}
              </span>
            </label>
          </div>
        </div>

        <div className='flex flex-col justify-between gap-3 border-t border-border bg-muted/50 px-6 py-4 sm:flex-row sm:items-center'>
          <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
            <MaterialIcon
              name='shield'
              size={16}
              className='text-muted-foreground'
            />
            <span>
              {t('files.deleteFolderAuditPrefix')}{' '}
              <strong className='font-medium text-foreground'>
                {operatorRole}
              </strong>{' '}
              {t('files.deleteFolderAuditSuffix')}
            </span>
          </div>
          <div className='flex items-center justify-end gap-2.5'>
            <Button
              variant='outline'
              disabled={pending}
              onClick={onClose}
              className='h-auto rounded-lg px-3.5 py-2 text-xs font-medium'
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant='destructive'
              disabled={!canSubmit}
              isLoading={pending}
              onClick={onConfirm}
              className='inline-flex h-auto items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium shadow-sm'
            >
              {!pending ? <MaterialIcon name='delete' size={16} /> : null}
              <span>{t('files.deleteFolderConfirm')}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
