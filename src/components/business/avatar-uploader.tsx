import { useMemo, useState } from 'react'
import { Camera, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_AVATARS } from '@/lib/default-avatars'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { initials } from '@/components/business/user-identity-data'

const accept = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const maxBytes = 10 * 1024 * 1024

export function AvatarUploader({
  value,
  name,
  disabled,
  onChange,
  pending: _pending,
  onPendingChange,
}: {
  value?: string
  name?: string
  disabled?: boolean
  onChange: (url?: string) => void
  pending: boolean
  onPendingChange: (pending: boolean) => void
}) {
  const { t } = useTranslation()
  const [preview, setPreview] = useState<string>()
  const [error, setError] = useState<string>()
  const [selectedPreset, setSelectedPreset] = useState<string>()
  const [presetBusy, setPresetBusy] = useState(false)
  const display = preview ?? value
  const fallback = useMemo(() => initials(name), [name])

  function pick(file?: File) {
    setError(undefined)
    if (!file) return
    if (!accept.includes(file.type) || file.size > maxBytes) {
      setError(t('settings.avatarSpec'))
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setSelectedPreset(undefined)
      setPreview(String(reader.result))
      onPendingChange(true)
    }
    reader.onerror = () => setError(t('common.error'))
    reader.readAsDataURL(file)
  }

  async function pickPreset(src: string) {
    if (disabled || presetBusy) return
    setError(undefined)
    setPresetBusy(true)
    try {
      const response = await fetch(src)
      if (!response.ok) throw new Error('fetch failed')
      const blob = await response.blob()
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('read failed'))
        reader.readAsDataURL(blob)
      })
      setPreview(undefined)
      setSelectedPreset(src)
      onPendingChange(false)
      onChange(dataUrl)
    } catch {
      setError(t('common.error'))
    } finally {
      setPresetBusy(false)
    }
  }

  return (
    <div className='space-y-3'>
      <div className='flex items-center gap-4'>
        {/* 宽高用内联锁定：Tailwind arbitrary size-* 有时未进 CSS，会导致 rounded-full 变椭圆 */}
        <div
          className='group relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-full border border-border bg-muted'
          style={{ width: 72, height: 72, borderRadius: '50%', flexShrink: 0 }}
        >
          {display ? (
            <img
              src={display}
              alt=''
              className='h-full w-full max-w-none object-cover'
              style={{
                width: '100%',
                height: '100%',
                maxWidth: 'none',
                objectFit: 'cover',
              }}
            />
          ) : fallback ? (
            <div className='flex h-full w-full items-center justify-center bg-primary text-lg font-semibold text-primary-foreground'>
              {fallback.slice(0, 1)}
            </div>
          ) : (
            <div className='flex h-full w-full items-center justify-center text-muted-foreground'>
              <UserRound className='h-7 w-7' />
            </div>
          )}
          <span className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100'>
            <Camera className='h-4 w-4' />
            <span className='mt-0.5 text-[11px]'>{t('settings.changeAvatar')}</span>
          </span>
        </div>
        <div className='space-y-2'>
          <div className='flex flex-wrap gap-2'>
            <label
              className={cn(
                'inline-flex',
                disabled && 'pointer-events-none opacity-50'
              )}
            >
              <input
                type='file'
                accept={accept.join(',')}
                className='sr-only'
                disabled={disabled}
                onChange={(event) => pick(event.target.files?.[0])}
              />
              <span className='inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-muted'>
                <Camera className='h-3.5 w-3.5 text-secondary' />
                {t('settings.selectImage')}
              </span>
            </label>
            {preview ? (
              <>
                <Button
                  size='sm'
                  variant='default'
                  onClick={() => {
                    onChange(preview)
                    setSelectedPreset(undefined)
                    setPreview(undefined)
                    onPendingChange(false)
                  }}
                >
                  {t('settings.confirmUpload')}
                </Button>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    setPreview(undefined)
                    onPendingChange(false)
                  }}
                >
                  {t('common.cancel')}
                </Button>
              </>
            ) : null}
          </div>
          <p className='text-xs text-muted-foreground'>
            {t('settings.avatarSpec')}
          </p>
        </div>
      </div>

      <div className='space-y-2'>
        <div className='space-y-0.5'>
          <p className='text-xs font-medium text-muted-foreground'>
            {t('settings.defaultAvatars')}
          </p>
          <p className='text-[11px] text-muted-foreground/80'>
            {t('settings.defaultAvatarsHint')}
          </p>
        </div>
        <div
          className={cn(
            'grid grid-cols-6 gap-2 sm:grid-cols-8 md:grid-cols-10',
            (disabled || presetBusy) && 'pointer-events-none opacity-50'
          )}
        >
          {DEFAULT_AVATARS.map((src) => {
            const active = selectedPreset === src
            return (
              <button
                key={src}
                type='button'
                disabled={disabled || presetBusy}
                aria-label={t('settings.defaultAvatars')}
                aria-pressed={active}
                className={cn(
                  'relative aspect-square overflow-hidden rounded-full border border-border bg-muted transition',
                  'hover:ring-2 hover:ring-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary',
                  active && 'ring-2 ring-secondary'
                )}
                onClick={() => void pickPreset(src)}
              >
                <img
                  src={src}
                  alt=''
                  className='h-full w-full object-cover'
                  draggable={false}
                />
              </button>
            )
          })}
        </div>
      </div>

      {error ? <p className='text-xs text-destructive'>{error}</p> : null}
    </div>
  )
}
