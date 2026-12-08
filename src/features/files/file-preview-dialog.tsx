import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { profileApi } from '@/api/system'
import { type DemoFile } from '@/lib/demo-seed'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { MaterialIcon } from '@/components/business/material-icon'
import { FilePreviewCanvas } from '@/features/files/file-preview-canvas'
import { resolvePreviewKind } from '@/features/files/file-preview-kind'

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

const EXT_ICON: Record<DemoFile['ext'], { icon: string; className: string }> = {
  pdf: {
    icon: 'picture_as_pdf',
    className: 'border border-red-500/30 bg-red-500/15 text-red-700 dark:text-red-300',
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

const ZOOM_STEPS = [75, 90, 100, 125, 150] as const

function truncateHash(hash: string) {
  const clean = hash.trim()
  if (clean.length <= 10) return clean
  return `${clean.slice(0, 4)}...${clean.slice(-4)}`
}

function formatCountdown(seconds: number) {
  const safe = Math.max(0, seconds)
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  return [h, m, s].map((part) => String(part).padStart(2, '0')).join(':')
}

/**
 * 文件预览弹窗。
 * 外壳对齐 Stitch；画布按格式真实渲染（pdf / 图片 / docx / xlsx），压缩包不可预览。
 */
export function FilePreviewDialog({
  file,
  level,
  policy,
  onClose,
}: {
  file: DemoFile
  level: DemoFile['level']
  policy: { watermark: boolean }
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [zoom, setZoom] = useState(100)
  const [fullscreen, setFullscreen] = useState(false)
  const [tokenLeft, setTokenLeft] = useState(1 * 3600 + 48 * 60 + 12)
  const kind = resolvePreviewKind(file.name)
  const previewable = kind !== 'unsupported'

  const profile = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.get(),
    staleTime: 60_000,
  })
  const operatorRole = profile.data?.roleCodes?.[0] || 'OPERATOR'
  const [clock, setClock] = useState(() => Date.now())

  useEffect(() => {
    if (!policy.watermark) return
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [policy.watermark])

  const watermarkText = useMemo(() => {
    const code = profile.data?.userCode || operatorRole
    const name =
      profile.data?.nickname || profile.data?.username || operatorRole
    const ip = profile.data?.lastLoginIp || '—'
    const stamp = new Date(clock).toISOString().replace('T', ' ').slice(0, 23)
    return `${code} · ${name} · ${ip} · ${stamp} · ${t('files.previewWatermark')}`
  }, [profile.data, operatorRole, clock, t])

  const glyph = {
    icon: file.glyph ?? EXT_ICON[file.ext].icon,
    className: EXT_ICON[file.ext].className,
  }
  const pill = LEVEL_PILL[level]
  const pathLabel = file.path.replace(/\/$/, '') || file.path
  const version = 'v2.4'
  const updatedAt =
    file.updated.includes(':') || file.updated.includes('-')
      ? file.updated
      : '2026-10-22 14:30'

  const zoomIndex = useMemo(
    () =>
      Math.max(
        0,
        ZOOM_STEPS.findIndex((step) => step === zoom)
      ),
    [zoom]
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTokenLeft((current) => (current > 0 ? current - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div
      className='fixed inset-0 z-50 flex items-center justify-center p-4'
      role='dialog'
      aria-modal='true'
      aria-labelledby='preview-file-modal-title'
    >
      <button
        type='button'
        className='absolute inset-0 bg-foreground/20 backdrop-blur-[2px] dark:bg-black/50'
        aria-label={t('common.cancel')}
        onClick={onClose}
      />
      <div
        className={cn(
          'relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl',
          fullscreen ? 'max-w-[1100px]' : 'max-w-5xl'
        )}
      >
        <div className='flex shrink-0 items-center justify-between gap-4 border-b border-border px-6 py-4'>
          <div className='flex min-w-0 items-center gap-3'>
            <div
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-lg',
                glyph.className
              )}
            >
              <MaterialIcon name={glyph.icon} size={22} />
            </div>
            <div className='min-w-0'>
              <div className='flex items-center gap-2'>
                <h3
                  id='preview-file-modal-title'
                  className='truncate font-headline-sm font-semibold text-foreground'
                >
                  {file.name}
                </h3>
                <span
                  className={cn(
                    'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
                    pill.className
                  )}
                >
                  {pill.label}
                </span>
              </div>
              <p className='mt-0.5 truncate font-code-sm text-[11px] text-muted-foreground'>
                {file.size} · {pathLabel} · {version}
              </p>
            </div>
          </div>
          <div className='flex shrink-0 items-center gap-2'>
            <button
              type='button'
              title={t('files.previewFullscreen')}
              aria-label={t('files.previewFullscreen')}
              onClick={() => setFullscreen((value) => !value)}
              className='rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
            >
              <MaterialIcon
                name={fullscreen ? 'fullscreen_exit' : 'fullscreen'}
                size={20}
              />
            </button>
            <button
              type='button'
              title={t('common.cancel')}
              aria-label={t('common.cancel')}
              onClick={onClose}
              className='rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
            >
              <MaterialIcon name='close' size={20} />
            </button>
          </div>
        </div>

        <div className='flex min-h-0 flex-1 overflow-hidden'>
          <div className='relative flex min-h-0 flex-1 flex-col overflow-hidden'>
            <div className='relative flex flex-1 flex-col items-center overflow-y-auto bg-muted/40 p-6'>
              <FilePreviewCanvas
                fileId={file.id}
                filename={file.name}
                zoom={zoom}
                watermark={policy.watermark}
                watermarkText={watermarkText}
              />

              {previewable ? (
                <div className='relative z-30 sticky bottom-2 mt-4 inline-flex items-center gap-3 rounded-full bg-foreground/85 px-4 py-1.5 text-[12px] text-background shadow-lg backdrop-blur-sm'>
                  <div className='flex items-center gap-1.5'>
                    <button
                      type='button'
                      disabled={zoomIndex <= 0}
                      onClick={() =>
                        setZoom(ZOOM_STEPS[Math.max(0, zoomIndex - 1)] ?? 100)
                      }
                      className='p-0.5 transition-colors hover:opacity-80 disabled:opacity-40'
                    >
                      <MaterialIcon name='remove' size={16} />
                    </button>
                    <span className='px-1 font-code-sm'>{zoom}%</span>
                    <button
                      type='button'
                      disabled={zoomIndex >= ZOOM_STEPS.length - 1}
                      onClick={() =>
                        setZoom(
                          ZOOM_STEPS[
                            Math.min(ZOOM_STEPS.length - 1, zoomIndex + 1)
                          ] ?? 100
                        )
                      }
                      className='p-0.5 transition-colors hover:opacity-80 disabled:opacity-40'
                    >
                      <MaterialIcon name='add' size={16} />
                    </button>
                  </div>
                  <div className='h-3.5 w-px bg-background/30' />
                  <span className='font-label-sm opacity-80'>
                    {t(`files.previewKind.${kind}`)}
                  </span>
                </div>
              ) : null}
            </div>
            {/* 仅网页覆盖水印，不写入原始文件 */}
            {policy.watermark ? (
              <PreviewPaneWatermark text={watermarkText} />
            ) : null}
          </div>

          <aside className='flex w-72 shrink-0 flex-col gap-5 overflow-y-auto border-l border-border bg-card p-5'>
            <div>
              <h4 className='font-headline-sm text-[14px] font-semibold text-foreground'>
                {t('files.previewSidebarTitle')}
              </h4>
              <p className='mt-0.5 text-[11px] text-muted-foreground'>
                {t('files.previewSidebarHint')}
              </p>
            </div>

            <div className='flex flex-col gap-3 text-[12px]'>
              <div>
                <div className='text-[11px] text-muted-foreground'>
                  {t('files.previewDir')}
                </div>
                <div className='mt-0.5 font-code-sm text-foreground'>
                  {pathLabel}
                </div>
              </div>
              <div>
                <div className='text-[11px] text-muted-foreground'>
                  {t('files.previewHash')}
                </div>
                <div className='mt-0.5 inline-block rounded border border-border bg-muted px-2 py-1 font-code-sm text-foreground'>
                  {truncateHash(file.hash)}
                </div>
              </div>
              <div>
                <div className='text-[11px] text-muted-foreground'>
                  {t('files.previewUploader')}
                </div>
                <div className='mt-0.5 font-medium text-foreground'>
                  {file.owner || file.creator}
                </div>
              </div>
              <div>
                <div className='text-[11px] text-muted-foreground'>
                  {t('files.previewUpdated')}
                </div>
                <div className='mt-0.5 font-code-sm text-foreground'>
                  {updatedAt}
                </div>
              </div>
            </div>

            <div className='flex flex-col gap-2.5 border-t border-border pt-4'>
              <div className='text-[11px] font-medium tracking-wider text-muted-foreground uppercase'>
                {t('files.previewDefenseTitle')}
              </div>
              <div className='flex flex-col gap-2'>
                {policy.watermark ? (
                  <div className='flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-[12px] font-medium text-emerald-700 dark:text-emerald-300'>
                    <MaterialIcon name='verified' size={15} />
                    <span>{t('files.previewDefenseWatermark')}</span>
                  </div>
                ) : null}
                <div className='flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-[12px] font-medium text-emerald-700 dark:text-emerald-300'>
                  <MaterialIcon name='key' size={15} />
                  <span>
                    {t('files.previewDefenseToken', {
                      time: formatCountdown(tokenLeft),
                    })}
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <div className='flex shrink-0 items-center justify-between gap-3 border-t border-border bg-muted/50 px-6 py-3.5'>
          <div className='flex items-center gap-1.5 font-label-sm text-[11px] text-muted-foreground'>
            <MaterialIcon
              name='verified_user'
              size={15}
              className='text-muted-foreground'
            />
            <span>{t('files.previewAudit', { role: operatorRole })}</span>
          </div>
          <Button
            variant='outline'
            onClick={onClose}
            className='h-auto rounded-lg px-4 py-1.5 font-body-sm font-medium'
          >
            {t('common.close')}
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * 预览区全屏网页水印：斜向平铺 + 明暗交替，不改动原始文件。
 */
function PreviewPaneWatermark({ text }: { text: string }) {
  const tiles = Array.from({ length: 48 }, (_, index) => index)
  return (
    <div
      aria-hidden
      className='pointer-events-none absolute inset-0 z-20 overflow-hidden select-none'
    >
      <div className='absolute top-1/2 left-1/2 flex w-[220%] -translate-x-1/2 -translate-y-1/2 -rotate-[28deg] flex-wrap content-center justify-center gap-x-12 gap-y-16'>
        {tiles.map((index) => (
          <span
            key={index}
            className={cn(
              'whitespace-nowrap font-label-sm text-[12px] font-semibold tracking-wider',
              index % 2 === 0
                ? 'text-foreground/20'
                : 'text-foreground/10'
            )}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}
