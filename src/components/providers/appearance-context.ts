import { createContext, useContext } from 'react'
import type {
  AppearanceConfig,
  AppLocale,
  ColorMode,
  CornerRadius,
  Density,
  NotificationPrefs,
  ThemePresetId,
} from '@/lib/appearance'

export interface AppearanceContextValue {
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

export const AppearanceContext = createContext<AppearanceContextValue | null>(null)

export function useAppearance() {
  const value = useContext(AppearanceContext)
  if (!value) throw new Error('AppearanceProvider is required')
  return value
}
