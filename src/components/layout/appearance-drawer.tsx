import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  premiumThemePresets,
  standardThemePresets,
  type CornerRadius,
  type ThemePresetItem,
} from '@/lib/appearance'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { MaterialIcon } from '@/components/business/material-icon'
import { useAppearance } from '@/components/providers/appearance-provider'

export function AppearanceDrawer({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const {
    appearance,
    setMode,
    setPreset,
    setBrandColor,
    setLocale,
    setDensity,
    setCornerRadius,
    setGridBackground,
    setHappyMode,
    resetAppearance,
  } = useAppearance()
  const [draftColor, setDraftColor] = useState(appearance.brandColor)

  const modeLabel =
    appearance.mode === 'dark'
      ? t('settings.dark')
      : appearance.mode === 'system'
        ? t('settings.system')
        : t('settings.light')

  return (
    <Sheet
      open={open}
      onClose={onClose}
      className='max-w-[420px]'
      footer={
        <div className='space-y-2'>
          <div className='flex gap-2'>
            <button
              type='button'
              onClick={resetAppearance}
              className='rounded-lg bg-surface-subtle-light px-4 py-2 font-body-md text-foreground-muted-light transition-colors hover:bg-surface-container-low hover:text-on-surface'
            >
              {t('settings.restore')}
            </button>
            <Button
              className='flex-1'
              onClick={() => {
                onClose()
                void navigate({ to: '/settings/appearance' })
              }}
            >
              {t('drawer.fullSettings')}
              <MaterialIcon name='arrow_forward' size={16} />
            </Button>
          </div>
          <div className='flex items-center justify-center gap-1.5 pt-1 font-label-sm text-foreground-muted-light'>
            <span className='h-1.5 w-1.5 rounded-full bg-status-success' />
            {t('drawer.savedLocal')}
          </div>
        </div>
      }
    >
      <div className='-mx-5 -mt-4 mb-5 flex items-start justify-between gap-3 border-b border-border px-5 py-4'>
        <div className='flex items-start gap-3'>
          <span className='flex h-9 w-9 items-center justify-center rounded-lg bg-secondary/10 text-secondary'>
            <MaterialIcon name='palette' size={20} />
          </span>
          <div>
            <h2 className='font-headline-sm text-on-surface'>{t('drawer.title')}</h2>
            <p className='font-label-sm text-foreground-muted-light'>
              {t('drawer.subtitle')}
            </p>
          </div>
        </div>
        <button
          type='button'
          className='inline-flex size-8 shrink-0 items-center justify-center rounded-lg p-0 text-foreground-muted-light transition-colors hover:bg-surface-subtle-light hover:text-on-surface'
          onClick={onClose}
          aria-label='close'
        >
          <MaterialIcon name='close' size={20} />
        </button>
      </div>

      <div className='space-y-6'>
        <div className='rounded-lg border border-border-light/70 bg-surface-subtle-light px-3 py-2.5 font-body-sm text-foreground-muted-light'>
          {t('drawer.banner')}
        </div>

        <section className='space-y-2'>
          <div className='flex items-center justify-between'>
            <h3 className='font-headline-sm'>{t('settings.mode')}</h3>
            <span className='font-label-sm text-muted-foreground'>
              {t('drawer.currentMode', { mode: modeLabel })}
            </span>
          </div>
          <div className='grid grid-cols-3 gap-2'>
            {(['light', 'dark', 'system'] as const).map((mode) => (
              <button
                key={mode}
                type='button'
                onClick={() => setMode(mode)}
                className={cn(
                  'rounded-xl border p-2 text-left',
                  appearance.mode === mode
                    ? 'border-brand ring-1 ring-brand'
                    : 'border-border hover:bg-muted'
                )}
              >
                <ModePreview mode={mode} />
                <div className='mt-2 flex items-center justify-between'>
                  <span className='font-label-sm'>
                    {t(
                      `settings.${mode === 'light' ? 'light' : mode === 'dark' ? 'dark' : 'system'}`
                    )}
                  </span>
                  {appearance.mode === mode ? (
                    <Check className='h-3.5 w-3.5 text-brand' />
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className='space-y-2'>
          <h3 className='font-headline-sm'>{t('settings.experienceTitle')}</h3>
          <div className='space-y-2 rounded-xl bg-surface-container-low p-2.5'>
            <div className='flex items-center justify-between gap-3 px-1 py-1'>
              <div className='min-w-0'>
                <div className='font-body-md-medium text-on-surface'>
                  {t('settings.gridBackground')}
                </div>
                <p className='font-label-sm text-muted-foreground'>
                  {t('settings.gridBackgroundShort')}
                </p>
              </div>
              <Switch
                checked={appearance.gridBackground}
                onCheckedChange={setGridBackground}
              />
            </div>
            <div className='flex items-center justify-between gap-3 px-1 py-1'>
              <div className='min-w-0'>
                <div className='font-body-md-medium text-on-surface'>
                  {t('settings.happyMode')}
                </div>
                <p className='font-label-sm text-muted-foreground'>
                  {t('settings.happyModeShort')}
                </p>
              </div>
              <Switch
                checked={appearance.happyMode}
                onCheckedChange={setHappyMode}
              />
            </div>
          </div>
        </section>

        <section className='space-y-2'>
          <div className='flex items-center justify-between gap-2'>
            <h3 className='font-headline-sm'>{t('settings.presets')}</h3>
            <span className='font-code-sm text-secondary'>
              {appearance.brandColor.toUpperCase()} · {t('drawer.inEffect')}
            </span>
          </div>
          <div className='grid grid-cols-2 gap-2'>
            {standardThemePresets.map((preset) => (
              <DrawerPresetButton
                key={preset.id}
                preset={preset}
                selected={appearance.preset === preset.id}
                locale={appearance.locale}
                onSelect={() => setPreset(preset.id)}
              />
            ))}
          </div>
        </section>

        <section className='space-y-2'>
          <div className='flex items-center justify-between gap-2'>
            <h3 className='font-headline-sm'>{t('settings.premiumPresets')}</h3>
            <span className='font-label-sm text-muted-foreground'>
              {t('settings.premiumPresetCount', {
                count: premiumThemePresets.length,
              })}
            </span>
          </div>
          <p className='font-body-sm text-muted-foreground'>
            {t('settings.premiumPresetsHint')}
          </p>
          <div className='grid grid-cols-2 gap-2'>
            {premiumThemePresets.map((preset) => (
              <DrawerPresetButton
                key={preset.id}
                preset={preset}
                selected={appearance.preset === preset.id}
                locale={appearance.locale}
                onSelect={() => setPreset(preset.id)}
                multiSwatch
              />
            ))}
          </div>
        </section>

        <section className='space-y-space-sm rounded-xl bg-surface-container-low p-space-sm'>
          <div className='flex items-center gap-space-xs'>
            <MaterialIcon
              name='colorize'
              size={18}
              className='text-secondary'
            />
            <h3 className='font-headline-sm'>{t('settings.custom')}</h3>
          </div>
          <div className='flex items-center gap-2'>
            <label className='relative h-9 w-10 shrink-0 overflow-hidden rounded-md border border-border'>
              <span
                className='absolute inset-0'
                style={{ backgroundColor: draftColor }}
              />
              <input
                type='color'
                value={draftColor}
                onChange={(event) => setDraftColor(event.target.value)}
                className='absolute inset-0 cursor-pointer opacity-0'
              />
            </label>
            <div className='relative flex-1'>
              <span className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-code-sm text-foreground-muted-light'>
                {t('drawer.hexPrefix')}
              </span>
              <Input
                value={draftColor}
                onChange={(event) => setDraftColor(event.target.value)}
                className='bg-surface-container-lowest pl-12 font-code-sm uppercase'
              />
            </div>
            <Button
              size='sm'
              variant='outline'
              className='bg-surface-subtle-light'
              onClick={() => {
                if (/^#[0-9A-Fa-f]{6}$/.test(draftColor)) {
                  setBrandColor(draftColor)
                }
              }}
            >
              {t('settings.apply')}
            </Button>
          </div>
          <p className='font-body-sm text-muted-foreground'>
            {t('drawer.wcagHint')}
          </p>
        </section>

        <section className='space-y-2'>
          <h3 className='font-headline-sm'>{t('settings.languageLocale')}</h3>
          <div className='grid grid-cols-2 gap-1 rounded-xl bg-surface-container-low p-1'>
            <button
              type='button'
              onClick={() => setLocale('zh-CN')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-body-md transition-all',
                appearance.locale === 'zh-CN'
                  ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                  : 'text-foreground-muted-light hover:bg-surface-container'
              )}
            >
              {appearance.locale === 'zh-CN' ? (
                <MaterialIcon
                  name='check'
                  size={16}
                  className='text-secondary'
                />
              ) : null}
              <span>{t('drawer.langZh')}</span>
            </button>
            <button
              type='button'
              onClick={() => setLocale('en')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-body-md transition-all',
                appearance.locale === 'en'
                  ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                  : 'text-foreground-muted-light hover:bg-surface-container'
              )}
            >
              {appearance.locale === 'en' ? (
                <MaterialIcon
                  name='check'
                  size={16}
                  className='text-secondary'
                />
              ) : null}
              <span>{t('drawer.langEn')}</span>
            </button>
          </div>
        </section>

        <section className='space-y-space-md pt-space-xs'>
          <div className='space-y-space-xs'>
            <div className='flex items-center justify-between'>
              <h3 className='font-headline-sm'>{t('settings.densityTitle')}</h3>
              <span className='font-label-sm text-muted-foreground'>
                {t('settings.densityDefault')}
              </span>
            </div>
            <div className='grid grid-cols-2 gap-space-sm'>
              {(['comfortable', 'compact'] as const).map((density) => (
                <button
                  key={density}
                  type='button'
                  onClick={() => setDensity(density)}
                  className={cn(
                    'flex items-center justify-between rounded-lg bg-surface-container-low p-2.5 text-left',
                    appearance.density === density
                      ? 'ring-1 ring-secondary'
                      : 'hover:bg-surface-subtle-light'
                  )}
                >
                  <div>
                    <div className='font-body-md-medium'>
                      {t(`settings.densityOptions.${density}`)}
                    </div>
                    <div className='font-label-sm text-muted-foreground'>
                      {t(`settings.densityOptions.${density}Hint`)}
                    </div>
                  </div>
                  <span
                    className={cn(
                      'flex h-4 w-4 items-center justify-center rounded-full border',
                      appearance.density === density
                        ? 'border-secondary bg-secondary text-white'
                        : 'border-border'
                    )}
                  >
                    {appearance.density === density ? (
                      <span className='h-1.5 w-1.5 rounded-full bg-white' />
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className='space-y-space-xs'>
            <div className='flex items-center justify-between'>
              <h3 className='font-headline-sm'>{t('settings.radiusTitle')}</h3>
              <span className='font-code-sm text-muted-foreground'>
                {appearance.cornerRadius}px
              </span>
            </div>
            <div className='grid grid-cols-3 gap-2'>
              {([4, 8, 12] as CornerRadius[]).map((radius) => (
                <button
                  key={radius}
                  type='button'
                  onClick={() => setCornerRadius(radius)}
                  className={cn(
                    'border border-border bg-surface-container-low px-2 py-3 font-body-sm transition-all',
                    appearance.cornerRadius === radius
                      ? 'ring-1 ring-secondary'
                      : 'hover:bg-surface-subtle-light'
                  )}
                  style={{ borderRadius: radius }}
                >
                  {t(`settings.radiusOptions.${radius}`)}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </Sheet>
  )
}

function DrawerPresetButton({
  preset,
  selected,
  locale,
  onSelect,
  multiSwatch = false,
}: {
  preset: ThemePresetItem
  selected: boolean
  locale: string
  onSelect: () => void
  multiSwatch?: boolean
}) {
  return (
    <button
      type='button'
      onClick={onSelect}
      className={cn(
        'flex items-center gap-2 rounded-lg bg-surface-container-low px-2.5 py-2.5 text-left transition-all',
        selected ? 'ring-1 ring-secondary' : 'hover:bg-surface-subtle-light'
      )}
    >
      {multiSwatch ? (
        <span className='flex shrink-0 items-center'>
          {preset.colors.map((tone, index) => (
            <span
              key={`${preset.id}-${tone}`}
              className={cn(
                'h-5 w-5 rounded-full border border-white shadow-xs',
                index > 0 && '-ml-1.5'
              )}
              style={{
                backgroundColor: tone,
                zIndex: preset.colors.length - index,
              }}
            />
          ))}
        </span>
      ) : (
        <span
          className='flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white shadow-xs'
          style={{ backgroundColor: preset.color }}
        >
          {selected ? <Check className='h-3 w-3 text-white' /> : null}
        </span>
      )}
      <span className='min-w-0 flex-1 truncate font-body-sm font-body-md-medium text-on-surface'>
        {locale === 'en' ? preset.nameEn : preset.name}
      </span>
      {selected && multiSwatch ? (
        <Check className='h-3.5 w-3.5 shrink-0 text-secondary' />
      ) : null}
    </button>
  )
}

function ModePreview({ mode }: { mode: 'light' | 'dark' | 'system' }) {
  if (mode === 'system') {
    return (
      <div className='flex h-12 overflow-hidden rounded-md border border-border'>
        <div className='w-1/2 bg-slate-100' />
        <div className='w-1/2 bg-slate-900' />
      </div>
    )
  }
  return (
    <div
      className={cn(
        'h-12 rounded-md border border-border p-1.5',
        mode === 'dark' ? 'bg-slate-900' : 'bg-slate-50'
      )}
    >
      <div
        className={cn(
          'mb-1 h-1.5 w-8 rounded-full',
          mode === 'dark' ? 'bg-slate-600' : 'bg-slate-300'
        )}
      />
      <div
        className={cn(
          'h-2 w-full rounded',
          mode === 'dark' ? 'bg-slate-700' : 'bg-white'
        )}
      />
    </div>
  )
}
