import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { hexToRgb, luminance, themePresets } from '@/lib/appearance'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MaterialIcon } from '@/components/business/material-icon'
import { useAppearance } from '@/components/providers/appearance-provider'

export function AppearancePage() {
  const { t } = useTranslation()
  const {
    appearance,
    setMode,
    setPreset,
    setBrandColor,
    setLocale,
    resetAppearance,
  } = useAppearance()
  const [draft, setDraft] = useState(appearance.brandColor)
  const rgb = hexToRgb(draft)
  const y = luminance(draft)

  useEffect(() => {
    setDraft(appearance.brandColor)
  }, [appearance.brandColor])

  return (
    <div className='flex w-full flex-col gap-space-lg'>
      <div className='flex flex-wrap items-start justify-between gap-3 rounded-xl bg-surface-container-lowest p-space-lg shadow-sm'>
        <div className='space-y-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <h2 className='font-headline-md text-on-surface'>
              {t('settings.appearanceTitle')}
            </h2>
            <Badge>{t('settings.appearanceBadge')}</Badge>
          </div>
          <p className='max-w-2xl font-body-sm text-foreground-muted-light'>
            {t('settings.appearanceDescDesign')}
          </p>
        </div>
        <Button variant='outline' onClick={resetAppearance}>
          <MaterialIcon name='restart_alt' size={16} />
          {t('settings.restoreShort')}
        </Button>
      </div>

      <div className='space-y-3 rounded-xl bg-surface-container-lowest p-space-lg shadow-sm'>
        <div className='flex items-center justify-between'>
          <div>
            <h3 className='font-headline-sm'>{t('settings.mode')}</h3>
            <p className='font-body-sm text-muted-foreground'>
              {t('settings.modeHint')}
            </p>
          </div>
          <Badge tone='brand'>{t('settings.instant')}</Badge>
        </div>
        <div className='grid gap-3 sm:grid-cols-3'>
          {(['light', 'dark', 'system'] as const).map((mode) => (
            <button
              key={mode}
              type='button'
              onClick={() => setMode(mode)}
              className={cn(
                'rounded-xl border p-3 text-left',
                appearance.mode === mode
                  ? 'border-brand ring-1 ring-brand'
                  : 'border-border hover:bg-muted'
              )}
            >
              <ModePreview mode={mode} />
              <div className='mt-3 flex items-start justify-between'>
                <div>
                  <div className='font-body-md-medium'>
                    {t(
                      `settings.${mode === 'light' ? 'light' : mode === 'dark' ? 'dark' : 'system'}`
                    )}
                  </div>
                  <div className='font-body-sm text-muted-foreground'>
                    {t(
                      `settings.${mode === 'light' ? 'lightHint' : mode === 'dark' ? 'darkHint' : 'systemHint'}`
                    )}
                  </div>
                </div>
                {appearance.mode === mode ? (
                  <Check className='h-4 w-4 text-brand' />
                ) : null}
              </div>
            </button>
          ))}
        </div>
        <p className='inline-flex items-start gap-1.5 font-body-sm text-foreground-muted-light'>
          <MaterialIcon name='auto_mode' size={16} className='mt-0.5 text-secondary' />
          {t('settings.systemQueryDesign')}
        </p>
      </div>

      <div className='space-y-3 rounded-xl bg-surface-container-lowest p-space-lg shadow-sm'>
        <div className='flex items-center justify-between gap-2'>
          <div>
            <h3 className='font-headline-sm'>{t('settings.presets')}</h3>
            <p className='font-body-sm text-muted-foreground'>
              {t('settings.presetsHint')}
            </p>
          </div>
          <span className='font-label-sm text-muted-foreground'>
            {t('settings.presetCount')}
          </span>
        </div>
        <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
          {themePresets.map((preset) => (
            <button
              key={preset.id}
              type='button'
              onClick={() => setPreset(preset.id)}
              className={cn(
                'flex items-center gap-3 rounded-xl bg-surface-container-low px-3 py-3 text-left transition-all',
                appearance.preset === preset.id
                  ? 'ring-1 ring-secondary'
                  : 'hover:bg-surface-subtle-light'
              )}
            >
              <span
                className='flex h-6 w-6 items-center justify-center rounded-full border border-white shadow-xs'
                style={{ backgroundColor: preset.color }}
              >
                {appearance.preset === preset.id ? (
                  <Check className='h-3.5 w-3.5 text-white' />
                ) : null}
              </span>
              <span>
                <span className='block font-body-md-medium'>
                  {appearance.locale === 'en' ? preset.nameEn : preset.name}
                  {preset.id === 'classic-blue' ? (
                    <span className='ml-1 font-label-sm text-muted-foreground'>
                      {t('settings.defaultTag')}
                    </span>
                  ) : null}
                </span>
                <span className='font-code-sm text-muted-foreground'>
                  {preset.color}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className='space-y-space-sm rounded-xl bg-surface-container-lowest p-space-lg shadow-sm'>
        <div className='flex items-center gap-space-xs'>
          <MaterialIcon name='colorize' size={18} className='text-secondary' />
          <h3 className='font-headline-sm'>{t('settings.custom')}</h3>
          <Badge>{t('settings.customHint')}</Badge>
        </div>
        <p className='font-body-sm text-muted-foreground'>
          {t('settings.customDescDesign')}
        </p>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-center'>
          <label className='relative h-12 w-14 shrink-0 overflow-hidden rounded-md border border-border'>
            <span className='absolute inset-0' style={{ backgroundColor: draft }} />
            <input
              type='color'
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className='absolute inset-0 cursor-pointer opacity-0'
            />
          </label>
          <div className='relative flex-1'>
            <span className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-code-sm text-foreground-muted-light'>
              {t('drawer.hexPrefix')}
            </span>
            <Input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className='bg-surface-container-low pl-12 font-code-sm uppercase'
            />
          </div>
          <Button
            onClick={() => {
              if (/^#[0-9A-Fa-f]{6}$/.test(draft)) setBrandColor(draft)
            }}
          >
            <MaterialIcon name='format_paint' size={16} />
            {t('settings.applyBrand')}
          </Button>
        </div>
        <div className='font-code-sm text-muted-foreground'>
          RGB({rgb.r}, {rgb.g}, {rgb.b}) ·{' '}
          {t('settings.luminanceLabel', { value: Math.round(y * 100) })}
        </div>
        <p className='font-body-sm text-foreground-muted-light'>
          {t('settings.customFollow')}
        </p>
      </div>

      <div className='space-y-3 rounded-xl bg-surface-container-lowest p-space-lg shadow-sm'>
        <h3 className='font-headline-sm'>{t('settings.languageIntl')}</h3>
        <p className='font-body-sm text-muted-foreground'>
          {t('settings.languageHint')}
        </p>
        <div className='grid gap-3 sm:grid-cols-2'>
          {(
            [
              ['zh-CN', '中', 'settings.zh', 'zh-CN (中国大陆标准)'],
              ['en', 'EN', 'settings.en', 'en-US (United States)'],
            ] as const
          ).map(([locale, mark, label, code]) => (
            <button
              key={locale}
              type='button'
              onClick={() => setLocale(locale)}
              className={cn(
                'flex items-center justify-between rounded-xl border p-4 text-left',
                appearance.locale === locale
                  ? 'border-brand ring-1 ring-brand'
                  : 'border-border'
              )}
            >
              <span className='flex items-center gap-3'>
                <span className='flex h-10 w-10 items-center justify-center rounded-full bg-secondary-fixed font-label-sm text-on-secondary-fixed'>
                  {mark}
                </span>
                <span>
                  <span className='block font-headline-sm'>{t(label)}</span>
                  <span className='font-body-sm text-muted-foreground'>
                    {code}
                  </span>
                </span>
              </span>
              {appearance.locale === locale ? (
                <Check className='h-4 w-4 text-brand' />
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary-fixed/60 px-4 py-3'>
        <p className='inline-flex items-center gap-1.5 font-body-sm text-on-secondary-fixed'>
          <MaterialIcon name='sync' size={16} />
          {t('settings.syncBarDesign')}
        </p>
        <Button variant='outline' onClick={resetAppearance}>
          <MaterialIcon name='restore' size={16} />
          {t('settings.restore')}
        </Button>
      </div>
    </div>
  )
}

function ModePreview({ mode }: { mode: 'light' | 'dark' | 'system' }) {
  if (mode === 'system') {
    return (
      <div className='flex h-20 overflow-hidden rounded-lg border border-border'>
        <div className='w-1/2 bg-slate-100 p-2'>
          <div className='h-2 w-10 rounded bg-slate-300' />
        </div>
        <div className='w-1/2 bg-slate-900 p-2'>
          <div className='h-2 w-10 rounded bg-slate-600' />
        </div>
      </div>
    )
  }
  return (
    <div
      className={cn(
        'h-20 rounded-lg border border-border p-2',
        mode === 'dark' ? 'bg-slate-900' : 'bg-slate-50'
      )}
    >
      <div
        className={cn(
          'mb-2 h-2 w-12 rounded',
          mode === 'dark' ? 'bg-slate-600' : 'bg-slate-200'
        )}
      />
      <div
        className={cn(
          'h-10 rounded-md',
          mode === 'dark' ? 'bg-slate-800' : 'bg-white shadow-xs'
        )}
      />
    </div>
  )
}
