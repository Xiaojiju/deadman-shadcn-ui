import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { filesApi } from '@/api/files'
import { MaterialIcon } from '@/components/business/material-icon'
import type { ProcessAttachment } from '@/features/process/process-inbox-meta'

/**
 * 待办/归档详情中的紧凑附件列表与大图预览。
 */
export function ProcessAttachmentGallery({
  attachments,
}: {
  attachments: ProcessAttachment[]
}) {
  const { t } = useTranslation()
  const [previews, setPreviews] = useState<Record<string, string>>({})
  const [active, setActive] = useState<ProcessAttachment | null>(null)

  useEffect(() => {
    let cancelled = false
    const urls: string[] = []
    async function load() {
      const next: Record<string, string> = {}
      for (const item of attachments) {
        if (!item.fileId) continue
        try {
          const blob = await filesApi.fetchBlob(item.fileId)
          if (
            !blob.type.startsWith('image/') &&
            !/\.(png|jpe?g|gif|webp)$/i.test(item.name)
          ) {
            continue
          }
          const url = URL.createObjectURL(blob)
          urls.push(url)
          next[item.key] = url
        } catch {
          // 无预览权限时仅展示文件名
        }
      }
      if (!cancelled) setPreviews(next)
    }
    void load()
    return () => {
      cancelled = true
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [attachments])

  const activeUrl = active ? previews[active.key] : undefined

  return (
    <div>
      {attachments.length === 0 ? (
        <p className='font-body-sm text-foreground-muted-light'>
          {t('process.inboxNoAttachments')}
        </p>
      ) : (
        <div className='flex flex-wrap items-center gap-4'>
          {attachments.map((item) => (
            <button
              key={item.key}
              type='button'
              onClick={() => setActive(item)}
              className='group flex items-center gap-3 rounded-lg border border-border-light bg-surface-light p-2 pr-3 text-left transition-all hover:border-secondary hover:bg-surface-muted-light'
            >
              <Thumb src={previews[item.key]} name={item.name} />
              <div className='flex min-w-0 flex-col gap-0.5'>
                <span className='truncate font-body-sm font-medium text-foreground-light group-hover:text-secondary'>
                  {item.name}
                </span>
                <span className='font-label-sm text-foreground-muted-light'>
                  {item.sizeLabel ? `${item.sizeLabel} · ` : ''}
                  {t('process.inboxAttachmentKind')}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
      {active ? (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm'>
          <button
            type='button'
            className='absolute inset-0'
            aria-label={t('common.close')}
            onClick={() => setActive(null)}
          />
          <div className='relative z-10 w-full max-w-3xl overflow-hidden rounded-xl border border-border-light bg-surface-light shadow-lg'>
            <div className='flex items-center justify-between border-b border-border-light px-5 py-3.5'>
              <span className='font-headline-sm text-foreground-light'>
                {active.name}
              </span>
              <button
                type='button'
                className='flex size-8 items-center justify-center rounded-md text-foreground-muted-light hover:bg-surface-muted-light'
                onClick={() => setActive(null)}
              >
                <MaterialIcon name='close' size={20} />
              </button>
            </div>
            <div className='flex max-h-[70vh] items-center justify-center bg-surface-muted-light p-4'>
              {activeUrl ? (
                <img
                  src={activeUrl}
                  alt={active.name}
                  className='max-h-[66vh] max-w-full object-contain'
                />
              ) : (
                <p className='font-body-sm text-foreground-muted-light'>
                  {t('process.inboxNoPreview')}
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function Thumb({ src, name }: { src?: string; name: string }) {
  return (
    <div className='relative h-14 w-14 shrink-0 overflow-hidden rounded border border-border-light bg-surface-muted-light'>
      {src ? (
        <img src={src} alt={name} className='h-full w-full object-cover' />
      ) : (
        <div className='flex h-full items-center justify-center text-foreground-muted-light'>
          <MaterialIcon name='attach_file' size={18} />
        </div>
      )}
    </div>
  )
}
