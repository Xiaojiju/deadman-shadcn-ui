import { useMemo, useState } from 'react'
import { Camera, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

const accept = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const maxBytes = 10 * 1024 * 1024

export function initials(name?: string) {
  const text = (name ?? '').trim()
  if (!text) return ''
  return text.slice(0, 2)
}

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
      setPreview(String(reader.result))
      onPendingChange(true)
    }
    reader.onerror = () => setError(t('common.error'))
    reader.readAsDataURL(file)
  }

  return (
    <div className='space-y-2'>
      <div className='flex items-center gap-4'>
        <div className='group relative h-[72px] w-[72px] overflow-hidden rounded-full border border-border bg-muted'>
          {display ? (
            <img src={display} alt='' className='h-full w-full object-cover' />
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
      {error ? <p className='text-xs text-destructive'>{error}</p> : null}
    </div>
  )
}
