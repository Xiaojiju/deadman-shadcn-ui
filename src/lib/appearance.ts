import {
  normalizeThemeTokens,
  paletteById,
  themePalettes,
  tokensFromBrand,
  type ThemeModeTokens,
  type ThemePaletteGroup,
} from '@/lib/theme-palettes'

export const APPEARANCE_KEY = 'THEME_CONFIG_V1'
export const NOTIFICATION_PREFS_KEY = 'NOTIFY_CONFIG_V1'
const LEGACY_NOTIFICATION_PREFS_KEY = 'NOTIFICATION_PREFS_V1'

/** 外观页可选主题条目。 */
export type ThemePresetItem = {
  id: string
  name: string
  nameEn: string
  color: string
  colors: string[]
  group: ThemePaletteGroup
}

/** 全部可选主题（标准 + 高级原色），用于查找与持久化。 */
export const themePresets: ThemePresetItem[] = themePalettes.map((item) => ({
  id: item.id,
  name: item.name,
  nameEn: item.nameEn,
  color: item.color,
  colors: item.colors ?? [item.color],
  group: item.group ?? 'standard',
}))

/** 标准 shadcn 色系。 */
export const standardThemePresets = themePresets.filter(
  (item) => item.group === 'standard'
)

/** 高级原色（独立栏目）。 */
export const premiumThemePresets = themePresets.filter(
  (item) => item.group === 'premium'
)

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
  /** 控制台内容区使用登录同款网格背景 */
  gridBackground: boolean
  /** 开心模式：点击按钮绽放烟花 */
  happyMode: boolean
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
  preset: 'blue',
  brandColor: '#2563eb',
  locale: 'zh-CN',
  density: 'comfortable',
  cornerRadius: 8,
  gridBackground: false,
  happyMode: false,
}

export const defaultNotificationPrefs: NotificationPrefs = {
  toast: true,
  sound: false,
  badge: true,
  org: true,
  workflow: true,
}

/** 旧版 preset id → 新版 shadcn 主题 id。 */
const LEGACY_PRESET_MAP: Record<string, ThemePresetId> = {
  'classic-blue': 'blue',
  indigo: 'violet',
  emerald: 'green',
  amber: 'orange',
  obsidian: 'slate',
}

export function normalizeHex(value: string) {
  const hex = value.trim()
  return /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex.toLowerCase() : null
}

function normalizePreset(raw?: string): ThemePresetId {
  if (!raw) return defaultAppearance.preset
  if (raw === 'custom') return 'custom'
  if (themePresets.some((item) => item.id === raw)) {
    return raw as ThemePresetId
  }
  return LEGACY_PRESET_MAP[raw] ?? defaultAppearance.preset
}

export function readAppearance(): AppearanceConfig {
  try {
    const raw = JSON.parse(
      localStorage.getItem(APPEARANCE_KEY) ?? 'null'
    ) as Partial<AppearanceConfig>
    const preset = normalizePreset(raw?.preset)
    const brand = raw?.brandColor ? normalizeHex(raw.brandColor) : null
    const presetColor =
      themePresets.find((item) => item.id === preset)?.color ??
      defaultAppearance.brandColor
    return {
      mode:
        raw?.mode === 'dark' || raw?.mode === 'system' || raw?.mode === 'light'
          ? raw.mode
          : defaultAppearance.mode,
      preset,
      brandColor:
        brand ??
        (preset === 'custom' ? defaultAppearance.brandColor : presetColor),
      locale: raw?.locale === 'en' ? 'en' : 'zh-CN',
      density: raw?.density === 'compact' ? 'compact' : 'comfortable',
      cornerRadius:
        raw?.cornerRadius === 4 || raw?.cornerRadius === 12
          ? raw.cornerRadius
          : 8,
      gridBackground: raw?.gridBackground === true,
      happyMode: raw?.happyMode === true,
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

function resolveTokens(config: AppearanceConfig): ThemeModeTokens {
  const theme = resolvedMode(config.mode)
  const palette = paletteById(config.preset)
  const raw = palette
    ? theme === 'dark'
      ? palette.dark
      : palette.light
    : tokensFromBrand(
        normalizeHex(config.brandColor) ?? defaultAppearance.brandColor,
        theme
      )
  // 统一校正：品牌色对比度 + muted/accent 不随主题色漂移
  return normalizeThemeTokens(raw, theme)
}

function applyTokens(root: HTMLElement, tokens: ThemeModeTokens) {
  root.style.setProperty('--primary', tokens.primary)
  root.style.setProperty('--primary-foreground', tokens.primaryForeground)
  root.style.setProperty('--secondary', tokens.secondary)
  root.style.setProperty('--secondary-foreground', tokens.secondaryForeground)
  root.style.setProperty('--accent', tokens.accent)
  root.style.setProperty('--accent-foreground', tokens.accentForeground)
  root.style.setProperty('--muted', tokens.muted)
  root.style.setProperty('--muted-foreground', tokens.mutedForeground)
  root.style.setProperty('--ring', tokens.ring)
  root.style.setProperty('--brand', tokens.brand)
  root.style.setProperty('--secondary-fixed', tokens.secondaryFixed)
  root.style.setProperty('--on-secondary-fixed', tokens.onSecondaryFixed)
  root.style.setProperty('--primary-container', tokens.primaryContainer)
  root.style.setProperty('--on-primary-container', tokens.onPrimaryContainer)
  root.style.setProperty('--on-primary', tokens.primaryForeground)
  // 兼容设计稿里大量使用 secondary 作为「品牌强调色」的场景：
  // 浅色模式下 secondary 是灰底，强调色走 brand/primary；
  // 同时把 surface-tint 对齐品牌色，便于图标底等。
  root.style.setProperty('--surface-tint', tokens.brand)
}

export function applyAppearance(config: AppearanceConfig) {
  const root = document.documentElement
  const theme = resolvedMode(config.mode)
  root.classList.toggle('dark', theme === 'dark')
  applyTokens(root, resolveTokens(config))
  const radius = config.cornerRadius
  root.style.setProperty('--radius', `${radius}px`)
  root.style.setProperty('--radius-sm', `${Math.max(0, radius - 4)}px`)
  root.style.setProperty('--radius-md', `${Math.max(0, radius - 2)}px`)
  root.style.setProperty('--radius-lg', `${radius}px`)
  root.style.setProperty('--radius-xl', `${radius + 4}px`)
  root.style.setProperty('--radius-2xl', `${radius + 8}px`)
  root.style.setProperty('--radius-DEFAULT', `${radius}px`)
  // 密度变量写到行内，避免仅依赖样式表选择器时被默认 :root 值盖住
  const compact = config.density === 'compact'
  root.style.setProperty('--density-y', compact ? '0.25rem' : '0.5rem')
  root.style.setProperty('--density-control-h', compact ? '2rem' : '2.25rem')
  root.style.setProperty('--density-table-py', compact ? '0.25rem' : '0.5rem')
  root.style.setProperty(
    '--density-table-head-h',
    compact ? '2rem' : '2.5rem'
  )
  root.dataset.density = config.density
  root.dataset.radius = String(radius)
  root.dataset.gridBackground = config.gridBackground ? 'on' : 'off'
  root.dataset.happyMode = config.happyMode ? 'on' : 'off'
  root.lang = config.locale === 'en' ? 'en' : 'zh-CN'
}

export function presetByColor(color: string): ThemePresetId {
  const match = themePresets.find(
    (item) => item.color.toLowerCase() === color.toLowerCase()
  )
  return match?.id ?? 'custom'
}
