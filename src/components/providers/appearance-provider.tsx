import {
  createContext,
  useCallback,
  useContext,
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
  type AppLocale,
  type ColorMode,
  type CornerRadius,
  type Density,
  type NotificationPrefs,
  type ThemePresetId,
} from '@/lib/appearance'
import { HappyModeEffects } from '@/components/providers/happy-mode-effects'

interface AppearanceContextValue {
  appearance: AppearanceConfig
  prefs: NotificationPrefs
  setMode: (mode: ColorMode) => void
  setPreset: (preset: ThemePresetId) => void
  setBrandColor: (color: string) => void
  setLocale: (locale: AppLocale) => void
  setDensity: (density: Density) => void
  setCornerRadius: (radius: CornerRadius) => void
  setGridBackground: (enabled: boolean) => void
  setHappyMode: (enabled: boolean) => void
  resetAppearance: () => void
  setPrefs: (prefs: NotificationPrefs) => void
  resetPrefs: () => void
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null)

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

export function useAppearance() {
  const value = useContext(AppearanceContext)
  if (!value) throw new Error('AppearanceProvider is required')
  return value
}
