import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  applyAppearance,
  defaultAppearance,
  defaultNotificationPrefs,
  normalizeHex,
  presetByColor,
  readAppearance,
  readNotificationPrefs,
  themePresets,
  writeAppearance,
  writeNotificationPrefs,
  type AppearanceConfig,
} from '@/lib/appearance'
import {
  AppearanceContext,
  type AppearanceContextValue,
} from '@/components/providers/appearance-context'
import { HappyModeEffects } from '@/components/providers/happy-mode-effects'

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation()
  const [appearance, setAppearance] = useState(readAppearance)
  const [prefs, setPrefsState] = useState(readNotificationPrefs)

  useEffect(() => {
    applyAppearance(appearance)
    void i18n.changeLanguage(appearance.locale)
    writeAppearance(appearance)
  }, [appearance, i18n])

  useEffect(() => {
    if (appearance.mode !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyAppearance(appearance)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [appearance])

  const update = useCallback((patch: Partial<AppearanceConfig>) => {
    setAppearance((current) => ({ ...current, ...patch }))
  }, [])

  const value = useMemo<AppearanceContextValue>(
    () => ({
      appearance,
      prefs,
      setMode: (mode) => update({ mode }),
      setPreset: (preset) => {
        const color =
          themePresets.find((item) => item.id === preset)?.color ??
          appearance.brandColor
        update({ preset, brandColor: color })
      },
      setBrandColor: (color) => {
        const brandColor = normalizeHex(color) ?? color
        update({ brandColor, preset: presetByColor(brandColor) })
      },
      setLocale: (locale) => update({ locale }),
      setDensity: (density) => update({ density }),
      setCornerRadius: (cornerRadius) => update({ cornerRadius }),
      setGridBackground: (gridBackground) => update({ gridBackground }),
      setHappyMode: (happyMode) => update({ happyMode }),
      resetAppearance: () => setAppearance({ ...defaultAppearance }),
      setPrefs: (next) => {
        setPrefsState(next)
        writeNotificationPrefs(next)
      },
      resetPrefs: () => {
        setPrefsState({ ...defaultNotificationPrefs })
        writeNotificationPrefs(defaultNotificationPrefs)
      },
    }),
    [appearance, prefs, update]
  )

  return (
    <AppearanceContext.Provider value={value}>
      <HappyModeEffects enabled={appearance.happyMode} />
      {children}
    </AppearanceContext.Provider>
  )
}
