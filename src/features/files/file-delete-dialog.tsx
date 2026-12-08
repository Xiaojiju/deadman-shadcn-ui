import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { profileApi } from '@/api/system'
import { type DemoFile } from '@/lib/demo-seed'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { MaterialIcon } from '@/components/business/material-icon'

/** 删除弹窗内密级胶囊，对齐设计稿短标签。 */
const LEVEL_PILL: Record<
  DemoFile['level'],
  { label: string; className: string }
> = {
  L1: {
    label: 'L1 完全公开',
    className: 'border-border bg-muted text-muted-foreground',
  },
  L2: {
    label: 'L2 全员可见',
    className:
      'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  L3: {
    label: 'L3 部门限定',
    className: 'border-primary/30 bg-primary/10 text-primary',
  },
  L4: {
    label: 'L4 敏感角色',
    className:
      'border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-200',
  },
}

const EXT_ICON: Record<
  DemoFile['ext'],
  { icon: string; className: string }
> = {
  pdf: {
    icon: 'picture_as_pdf',
    className: 'bg-red-500/15 text-red-700 dark:text-red-300',
  },
  docx: {
    icon: 'description',
    className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  png: {
    icon: 'image',
    className: 'bg-primary/10 text-primary',
  },
  xlsx: {
    icon: 'table_chart',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  zip: {
    icon: 'folder_zip',
    className: 'bg-muted text-muted-foreground',
  },
}

function truncateHash(hash: string) {
  const clean = hash.trim()
  if (clean.length <= 10) return clean
  return `${clean.slice(0, 4)}...${clean.slice(-4)}`
}

/**
 * 文件删除确认弹窗。
 * 视觉一比一对齐 Stitch 设计：警告头、资产摘要、影响说明、文件名确认与审计页脚。
 */
export function FileDeleteDialog({
  file,
  level,
  pending,
  onClose,
  onConfirm,
}: {
  file: DemoFile
  /** 当前生效密级（含本地策略覆盖）。 */
  level: DemoFile['level']
  pending: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  /** 初态与设计稿一致：已填入文件名，需勾选确认后才能提交。 */
  const [typed, setTyped] = useState(file.name)
  const [acknowledged, setAcknowledged] = useState(true)
  const nameMatched = typed.trim() === file.name
  const canSubmit = nameMatched && acknowledged && !pending

  const profile = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.get(),
    staleTime: 60_000,
  })
  const operatorRole = profile.data?.roleCodes?.[0] || 'OPERATOR'

  const glyph = {
    icon: file.glyph ?? EXT_ICON[file.ext].icon,
    className: EXT_ICON[file.ext].className,
  }
  const pill = LEVEL_PILL[level]

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, pending])

  async function copyName() {
    try {
      await navigator.clipboard.writeText(file.name)
      toast.success(t('files.deleteCopied'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('common.error'))
    }
  }

  return (
    <div
      className='fixed inset-0 z-50 flex items-center justify-center p-4'
      role='dialog'
      aria-modal='true'
      aria-labelledby='delete-file-modal-title'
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
      <div className='relative z-10 w-full max-w-[540px] overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl'>
        <div className='flex items-start justify-between gap-3 border-b border-border px-6 py-4'>
          <div className='flex items-start gap-3'>
            <div className='flex size-10 shrink-0 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/15 text-red-600 dark:text-red-300'>
              <MaterialIcon name='warning' size={22} />
            </div>
            <div>
              <h3
                id='delete-file-modal-title'
                className='font-headline-sm font-semibold text-foreground'
              >
                {t('files.deleteTitle')}
              </h3>
              <p className='mt-0.5 font-label-sm text-muted-foreground'>
                {t('files.deleteSubtitle')}
              </p>
            </div>
          </div>
          <button
            type='button'
            aria-label={t('common.cancel')}
            disabled={pending}
            onClick={onClose}
            className='rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50'
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='flex flex-col gap-4 p-6'>
          <div className='flex flex-col gap-2.5 rounded-lg border border-border bg-muted/40 p-3.5'>
            <div className='flex items-start gap-3'>
              <div
                className={cn(
                  'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
                  glyph.className
                )}
              >
                <MaterialIcon name={glyph.icon} size={20} />
              </div>
              <div className='min-w-0 flex-1'>
                <div className='flex items-center justify-between gap-2'>
                  <span className='truncate font-body-md-medium text-body-sm font-semibold text-foreground'>
                    {file.name}
                  </span>
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                      pill.className
                    )}
                  >
                    {pill.label}
                  </span>
                </div>
                <div className='mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-code-sm text-[11px] text-muted-foreground'>
                  <span>
                    {t('files.size')}: {file.size}
                  </span>
                  <span>·</span>
                  <span className='truncate'>
                    {t('files.deletePath')}: {file.path}
                  </span>
                </div>
              </div>
            </div>
            <div className='flex items-center justify-between border-t border-border/60 pt-2 font-label-sm text-[11px] text-muted-foreground'>
              <span>{t('files.deleteHash')}</span>
              <span className='rounded border border-border bg-background px-1.5 py-0.5 font-code-sm text-foreground'>
                {truncateHash(file.hash)}
              </span>
            </div>
          </div>

          <div className='flex flex-col gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5'>
            <div className='flex items-start gap-2 font-body-sm text-[12px] leading-relaxed text-amber-950 dark:text-amber-100'>
              <MaterialIcon
                name='link_off'
                size={16}
                className='mt-0.5 shrink-0 text-amber-700 dark:text-amber-300'
              />
              <p>
                <strong className='font-semibold'>
                  {t('files.deleteImpactTitle')}
                </strong>
                {t('files.deleteImpactBody')}
              </p>
            </div>
            <div className='flex items-start gap-2 font-body-sm text-[12px] leading-relaxed text-amber-950 dark:text-amber-100'>
              <MaterialIcon
                name='delete_forever'
                size={16}
                className='mt-0.5 shrink-0 text-amber-700 dark:text-amber-300'
              />
              <p>
                <strong className='font-semibold'>
                  {t('files.deleteIrreversibleTitle')}
                </strong>
                {t('files.deleteIrreversibleBody')}
              </p>
            </div>
          </div>

          <div className='flex flex-col gap-3 pt-1'>
            <div className='flex flex-col gap-1.5'>
              <div className='flex items-center justify-between'>
                <label
                  htmlFor='confirm-delete-filename'
                  className='font-label-sm font-medium text-foreground'
                >
                  {t('files.deleteConfirmLabel')}
                </label>
                <button
                  type='button'
                  onClick={() => void copyName()}
                  className='inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-muted px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground'
                >
                  <MaterialIcon name='content_copy' size={12} />
                  <span>{t('files.deleteCopyName')}</span>
                </button>
              </div>
              <input
                id='confirm-delete-filename'
                type='text'
                value={typed}
                disabled={pending}
                placeholder={file.name}
                onChange={(event) => setTyped(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && canSubmit) onConfirm()
                }}
                className={cn(
                  'h-9 w-full rounded-lg border border-input bg-transparent px-3 font-body-sm text-foreground transition-all outline-none placeholder:text-muted-foreground focus:border-red-500 focus:ring-1 focus:ring-red-500',
                  nameMatched && typed.length > 0 && 'border-red-500'
                )}
              />
            </div>
            <label className='flex cursor-pointer items-center gap-2 select-none'>
              <Checkbox
                checked={acknowledged}
                disabled={pending}
                onCheckedChange={(value) => setAcknowledged(value === true)}
                className='border-border data-[state=checked]:border-red-600 data-[state=checked]:bg-red-600 data-[state=checked]:text-white'
              />
              <span className='font-body-sm text-[12px] text-muted-foreground'>
                {t('files.deleteAck')}
              </span>
            </label>
          </div>
        </div>

        <div className='flex items-center justify-between gap-3 border-t border-border bg-muted/50 px-6 py-3.5'>
          <div className='flex items-center gap-1.5 font-label-sm text-[11px] text-muted-foreground'>
            <MaterialIcon
              name='verified_user'
              size={15}
              className='text-muted-foreground'
            />
            <span>{t('files.deleteAudit', { role: operatorRole })}</span>
          </div>
          <div className='flex items-center gap-2.5'>
            <Button
              variant='outline'
              disabled={pending}
              onClick={onClose}
              className='h-auto rounded-lg px-3.5 py-1.5 font-body-sm font-medium'
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant='destructive'
              disabled={!canSubmit}
              isLoading={pending}
              onClick={onConfirm}
              className='inline-flex h-auto items-center gap-1.5 rounded-lg px-4 py-1.5 font-body-md-medium text-body-sm font-medium shadow-xs'
            >
              {!pending ? <MaterialIcon name='delete' size={16} /> : null}
              <span>{t('files.deleteConfirm')}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
