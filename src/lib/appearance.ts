export const APPEARANCE_KEY = 'THEME_CONFIG_V1'
export const NOTIFICATION_PREFS_KEY = 'NOTIFY_CONFIG_V1'
const LEGACY_NOTIFICATION_PREFS_KEY = 'NOTIFICATION_PREFS_V1'

export const themePresets = [
  {
    id: 'classic-blue',
    name: '经典蓝',
    nameEn: 'Classic Blue',
    color: '#0051d5',
  },
  {
    id: 'indigo',
    name: '科技深靛',
    nameEn: 'Tech Indigo',
    color: '#4F46E5',
  },
  {
    id: 'emerald',
    name: '祖母绿翠',
    nameEn: 'Emerald',
    color: '#059669',
  },
  {
    id: 'violet',
    name: '极客紫罗兰',
    nameEn: 'Geek Violet',
    color: '#7C3AED',
  },
  {
    id: 'amber',
    name: '活力暖琥珀',
    nameEn: 'Warm Amber',
    color: '#D97706',
  },
  {
    id: 'rose',
    name: '典雅玫瑰',
    nameEn: 'Elegant Rose',
    color: '#E11D48',
  },
] as const

export type ThemePresetId = (typeof themePresets)[number]['id'] | 'custom'
export type ColorMode = 'light' | 'dark' | 'system'
export type AppLocale = 'zh-CN' | 'en'
export type Density = 'comfortable' | 'compact'
export type CornerRadius = 4 | 8 | 12

export interface AppearanceConfig {
  mode: ColorMode
  preset: ThemePresetId
  brandColor: string
  locale: AppLocale
  density: Density
  cornerRadius: CornerRadius
}

export interface NotificationPrefs {
  toast: boolean
  sound: boolean
  badge: boolean
  org: boolean
  workflow: boolean
}

export const defaultAppearance: AppearanceConfig = {
  mode: 'light',
  preset: 'classic-blue',
  brandColor: '#0051d5',
  locale: 'zh-CN',
  density: 'comfortable',
  cornerRadius: 8,
}

export const defaultNotificationPrefs: NotificationPrefs = {
  toast: true,
  sound: false,
  badge: true,
  org: true,
  workflow: true,
}

export function normalizeHex(value: string) {
  const hex = value.trim()
  return /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex.toLowerCase() : null
}

export function readAppearance(): AppearanceConfig {
  try {
    const raw = JSON.parse(
      localStorage.getItem(APPEARANCE_KEY) ?? 'null'
    ) as Partial<AppearanceConfig>
    const brand = raw?.brandColor ? normalizeHex(raw.brandColor) : null
    const preset = themePresets.some((item) => item.id === raw?.preset)
      ? (raw.preset as ThemePresetId)
      : raw?.preset === 'custom'
        ? 'custom'
        : defaultAppearance.preset
    return {
      mode:
        raw?.mode === 'dark' || raw?.mode === 'system' || raw?.mode === 'light'
          ? raw.mode
          : defaultAppearance.mode,
      preset,
      brandColor: brand ?? defaultAppearance.brandColor,
      locale: raw?.locale === 'en' ? 'en' : 'zh-CN',
      density: raw?.density === 'compact' ? 'compact' : 'comfortable',
      cornerRadius:
        raw?.cornerRadius === 4 || raw?.cornerRadius === 12
          ? raw.cornerRadius
          : 8,
    }
  } catch {
    return { ...defaultAppearance }
  }
}

export function writeAppearance(config: AppearanceConfig) {
  localStorage.setItem(APPEARANCE_KEY, JSON.stringify(config))
}

export function readNotificationPrefs(): NotificationPrefs {
  try {
    const stored =
      localStorage.getItem(NOTIFICATION_PREFS_KEY) ??
      localStorage.getItem(LEGACY_NOTIFICATION_PREFS_KEY)
    const raw = JSON.parse(stored ?? 'null') as Partial<NotificationPrefs>
    return {
      toast: raw?.toast ?? defaultNotificationPrefs.toast,
      sound: raw?.sound ?? defaultNotificationPrefs.sound,
      badge: raw?.badge ?? defaultNotificationPrefs.badge,
      org: raw?.org ?? defaultNotificationPrefs.org,
      workflow: raw?.workflow ?? defaultNotificationPrefs.workflow,
    }
  } catch {
    return { ...defaultNotificationPrefs }
  }
}

export function writeNotificationPrefs(prefs: NotificationPrefs) {
  localStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(prefs))
  localStorage.removeItem(LEGACY_NOTIFICATION_PREFS_KEY)
}

export function hexToHsl(hex: string) {
  const value = normalizeHex(hex) ?? defaultAppearance.brandColor
  const r = parseInt(value.slice(1, 3), 16) / 255
  const g = parseInt(value.slice(3, 5), 16) / 255
  const b = parseInt(value.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  const l = (max + min) / 2
  const d = max - min
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      default:
        h = (r - g) / d + 4
    }
    h /= 6
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`
}

export function hexToRgb(hex: string) {
  const value = normalizeHex(hex) ?? defaultAppearance.brandColor
  const r = parseInt(value.slice(1, 3), 16)
  const g = parseInt(value.slice(3, 5), 16)
  const b = parseInt(value.slice(5, 7), 16)
  return { r, g, b }
}

export function luminance(hex: string) {
  const { r, g, b } = hexToRgb(hex)
  const toLin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b)
}

export function resolvedMode(mode: ColorMode) {
  if (mode !== 'system') return mode
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

export function applyAppearance(config: AppearanceConfig) {
  const root = document.documentElement
  const theme = resolvedMode(config.mode)
  root.classList.toggle('dark', theme === 'dark')
  // Brand must be a valid CSS color (hex). HSL component strings break bg-brand/text-brand.
  root.style.setProperty(
    '--brand',
    normalizeHex(config.brandColor) ?? defaultAppearance.brandColor
  )
  root.style.setProperty('--radius', `${config.cornerRadius}px`)
  root.dataset.density = config.density
  root.lang = config.locale === 'en' ? 'en' : 'zh-CN'
}

export function presetByColor(color: string): ThemePresetId {
  const match = themePresets.find(
    (item) => item.color.toLowerCase() === color.toLowerCase()
  )
  return match?.id ?? 'custom'
}
