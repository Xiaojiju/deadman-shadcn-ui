/**
 * shadcn 可选主题色板。
 * 每个主题提供 light / dark 下的 primary、secondary、accent、ring 等语义色。
 */

export type ThemeModeTokens = {
  primary: string
  primaryForeground: string
  secondary: string
  secondaryForeground: string
  accent: string
  accentForeground: string
  muted: string
  mutedForeground: string
  ring: string
  brand: string
  /** 头像 / 芯片等浅色容器 */
  secondaryFixed: string
  onSecondaryFixed: string
  primaryContainer: string
  onPrimaryContainer: string
}

/** 主题色板分组：标准 shadcn 色系 / 高级原色。 */
export type ThemePaletteGroup = 'standard' | 'premium'

export type ThemePalette = {
  id: string
  name: string
  nameEn: string
  /** 色板预览色（通常等于 light.primary） */
  color: string
  /** 多色预览（高级原色等组合色板） */
  colors?: string[]
  /** 分组，默认标准色系 */
  group?: ThemePaletteGroup
  light: ThemeModeTokens
  dark: ThemeModeTokens
}

/** 浅色页面底，用于对比度校验。 */
const LIGHT_SURFACE = '#f8f9ff'
/** 深色页面底，用于对比度校验。 */
const DARK_SURFACE = '#090d16'
/** 浅色 muted 中性面（不随主题色漂移）。 */
const LIGHT_MUTED = '#f1f5f9'
/** 深色 muted 中性面。 */
const DARK_MUTED = '#1e293b'
const LIGHT_MUTED_FG = '#64748b'
const DARK_MUTED_FG = '#94a3b8'

/** 解析 #RRGGBB 为通道。 */
function parseHex(hex: string) {
  const value = hex.replace('#', '')
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  }
}

/** 通道拼回 #rrggbb。 */
function toHex(r: number, g: number, b: number) {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')}`
}

/** 相对亮度，用于决定前景色黑白。 */
function relativeLuminance(hex: string) {
  const { r, g, b } = parseHex(hex)
  const toLin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b)
}

/** WCAG 对比度。 */
function contrastRatio(a: string, b: string) {
  const l1 = relativeLuminance(a)
  const l2 = relativeLuminance(b)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

/** 在两色之间插值；amount=0 保留 from，1 变为 to。 */
function mixHex(from: string, to: string, amount: number) {
  const a = parseHex(from)
  const b = parseHex(to)
  const t = Math.max(0, Math.min(1, amount))
  return toHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  )
}

/** 在品牌色上自动选黑/白前景。 */
function onColor(hex: string) {
  return relativeLuminance(hex) > 0.45 ? '#0a0a0a' : '#ffffff'
}

/**
 * 调整颜色直到相对背景达到最低对比度。
 * 浅底偏亮色会加深，深底偏暗色会提亮，避免 text-secondary / 按钮色发灰。
 */
function ensureContrast(hex: string, background: string, minRatio = 4.5) {
  if (contrastRatio(hex, background) >= minRatio) return hex.toLowerCase()
  const toward = relativeLuminance(background) > 0.5 ? '#000000' : '#ffffff'
  let result = hex
  for (let step = 0.08; step <= 1; step += 0.08) {
    result = mixHex(hex, toward, step)
    if (contrastRatio(result, background) >= minRatio) {
      return result.toLowerCase()
    }
  }
  return toward
}

/** 生成偏浅的品牌容器色（芯片底、accent）。 */
function softContainer(brand: string, softHint?: string) {
  const hint = softHint && relativeLuminance(softHint) >= 0.72 ? softHint : null
  return (hint ?? mixHex(brand, '#ffffff', 0.88)).toLowerCase()
}

/** 生成偏深的品牌容器色（暗色芯片底）。 */
function deepContainer(brand: string, deepHint?: string) {
  const hint = deepHint && relativeLuminance(deepHint) <= 0.28 ? deepHint : null
  return (hint ?? mixHex(brand, '#000000', 0.55)).toLowerCase()
}

/**
 * 归一化任意主题 token：保证品牌色在当前模式下可读，
 * muted 保持中性面，accent / container 落在正确明度区间。
 */
export function normalizeThemeTokens(
  tokens: ThemeModeTokens,
  mode: 'light' | 'dark'
): ThemeModeTokens {
  const surface = mode === 'dark' ? DARK_SURFACE : LIGHT_SURFACE
  const brand = ensureContrast(tokens.brand || tokens.primary, surface, 4.5)
  const brandFg = onColor(brand)

  if (mode === 'light') {
    const accent = softContainer(brand, tokens.accent)
    const container = softContainer(brand, tokens.secondaryFixed)
    const onAccent = ensureContrast(
      tokens.accentForeground || brand,
      accent,
      4.5
    )
    const onContainer = ensureContrast(
      tokens.onSecondaryFixed || brand,
      container,
      4.5
    )
    return {
      primary: brand,
      primaryForeground: brandFg,
      secondary: brand,
      secondaryForeground: brandFg,
      accent,
      accentForeground: onAccent,
      muted: LIGHT_MUTED,
      mutedForeground: LIGHT_MUTED_FG,
      ring: brand,
      brand,
      secondaryFixed: container,
      onSecondaryFixed: onContainer,
      primaryContainer: container,
      onPrimaryContainer: onContainer,
    }
  }

  const accent = deepContainer(brand, tokens.accent)
  const container = deepContainer(brand, tokens.secondaryFixed)
  const onAccent = ensureContrast(
    tokens.accentForeground || '#f8fafc',
    accent,
    4.5
  )
  const onContainer = ensureContrast(
    tokens.onSecondaryFixed || '#f8fafc',
    container,
    4.5
  )
  return {
    primary: brand,
    primaryForeground: brandFg,
    secondary: brand,
    secondaryForeground: brandFg,
    accent,
    accentForeground: onAccent,
    muted: DARK_MUTED,
    mutedForeground: DARK_MUTED_FG,
    ring: brand,
    brand,
    secondaryFixed: container,
    onSecondaryFixed: onContainer,
    primaryContainer: container,
    onPrimaryContainer: onContainer,
  }
}

/**
 * 由「主色 + 中性底 + 可选强调」拼一套语义色，供高级原色使用。
 * 实际可读性由 normalizeThemeTokens 在应用时兜底。
 *
 * @param brand 品牌主色（按钮 / 焦点环）
 * @param soft 浅色中性底（accent / container）
 * @param deep 深色中性（暗色模式容器等，缺省用 brand）
 */
function premiumTokens(
  brand: string,
  soft: string,
  deep?: string
): { light: ThemeModeTokens; dark: ThemeModeTokens } {
  const deepTone = deep ?? brand
  return {
    light: {
      primary: brand,
      primaryForeground: onColor(brand),
      secondary: brand,
      secondaryForeground: onColor(brand),
      accent: soft,
      accentForeground: deepTone,
      muted: LIGHT_MUTED,
      mutedForeground: LIGHT_MUTED_FG,
      ring: brand,
      brand,
      secondaryFixed: soft,
      onSecondaryFixed: deepTone,
      primaryContainer: soft,
      onPrimaryContainer: deepTone,
    },
    dark: {
      primary: brand,
      primaryForeground: onColor(brand),
      secondary: brand,
      secondaryForeground: onColor(brand),
      accent: deepTone,
      accentForeground: soft,
      muted: DARK_MUTED,
      mutedForeground: DARK_MUTED_FG,
      ring: brand,
      brand,
      secondaryFixed: deepTone,
      onSecondaryFixed: soft,
      primaryContainer: deepTone,
      onPrimaryContainer: soft,
    },
  }
}

/** 由单色品牌色派生一套可用的语义色（自定义主题）。 */
export function tokensFromBrand(
  brand: string,
  mode: 'light' | 'dark'
): ThemeModeTokens {
  const fg = onColor(brand)
  if (mode === 'dark') {
    return {
      primary: brand,
      primaryForeground: fg,
      secondary: brand,
      secondaryForeground: fg,
      accent: DARK_MUTED,
      accentForeground: '#f8fafc',
      muted: DARK_MUTED,
      mutedForeground: DARK_MUTED_FG,
      ring: brand,
      brand,
      secondaryFixed: deepContainer(brand),
      onSecondaryFixed: '#e2e8f0',
      primaryContainer: deepContainer(brand),
      onPrimaryContainer: '#e2e8f0',
    }
  }
  // 本仓库大量 text-secondary / bg-secondary 用作品牌强调色，故 secondary 与 primary 对齐。
  return {
    primary: brand,
    primaryForeground: fg,
    secondary: brand,
    secondaryForeground: fg,
    accent: softContainer(brand),
    accentForeground: ensureContrast(brand, softContainer(brand), 4.5),
    muted: LIGHT_MUTED,
    mutedForeground: LIGHT_MUTED_FG,
    ring: brand,
    brand,
    secondaryFixed: softContainer(brand),
    onSecondaryFixed: ensureContrast(brand, softContainer(brand), 4.5),
    primaryContainer: softContainer(brand),
    onPrimaryContainer: ensureContrast(brand, softContainer(brand), 4.5),
  }
}

/**
 * shadcn 主题预设（与官方 Themes 色系对齐的常用集合）。
 * @see https://ui.shadcn.com/themes
 */
export const themePalettes: ThemePalette[] = [
  {
    id: 'blue',
    name: '蓝色',
    nameEn: 'Blue',
    color: '#2563eb',
    light: {
      primary: '#2563eb',
      primaryForeground: '#f8fafc',
      secondary: '#2563eb',
      secondaryForeground: '#f8fafc',
      accent: '#eff6ff',
      accentForeground: '#1e3a8a',
      muted: '#f1f5f9',
      mutedForeground: '#64748b',
      ring: '#2563eb',
      brand: '#2563eb',
      secondaryFixed: '#dbeafe',
      onSecondaryFixed: '#1e3a8a',
      primaryContainer: '#dbeafe',
      onPrimaryContainer: '#1e3a8a',
    },
    dark: {
      primary: '#3b82f6',
      primaryForeground: '#0b1220',
      secondary: '#3b82f6',
      secondaryForeground: '#0b1220',
      accent: '#1e293b',
      accentForeground: '#f8fafc',
      muted: '#1e293b',
      mutedForeground: '#94a3b8',
      ring: '#3b82f6',
      brand: '#3b82f6',
      secondaryFixed: '#1e3a8a',
      onSecondaryFixed: '#dbeafe',
      primaryContainer: '#1e3a8a',
      onPrimaryContainer: '#dbeafe',
    },
  },
  {
    id: 'zinc',
    name: '锌灰',
    nameEn: 'Zinc',
    color: '#18181b',
    light: {
      primary: '#18181b',
      primaryForeground: '#fafafa',
      secondary: '#18181b',
      secondaryForeground: '#fafafa',
      accent: '#f4f4f5',
      accentForeground: '#18181b',
      muted: '#f4f4f5',
      mutedForeground: '#71717a',
      ring: '#18181b',
      brand: '#18181b',
      secondaryFixed: '#e4e4e7',
      onSecondaryFixed: '#27272a',
      primaryContainer: '#e4e4e7',
      onPrimaryContainer: '#27272a',
    },
    dark: {
      primary: '#fafafa',
      primaryForeground: '#18181b',
      secondary: '#fafafa',
      secondaryForeground: '#18181b',
      accent: '#27272a',
      accentForeground: '#fafafa',
      muted: '#27272a',
      mutedForeground: '#a1a1aa',
      ring: '#d4d4d8',
      brand: '#fafafa',
      secondaryFixed: '#3f3f46',
      onSecondaryFixed: '#f4f4f5',
      primaryContainer: '#3f3f46',
      onPrimaryContainer: '#f4f4f5',
    },
  },
  {
    id: 'slate',
    name: '石板灰',
    nameEn: 'Slate',
    color: '#0f172a',
    light: {
      primary: '#0f172a',
      primaryForeground: '#f8fafc',
      secondary: '#0f172a',
      secondaryForeground: '#f8fafc',
      accent: '#f1f5f9',
      accentForeground: '#0f172a',
      muted: '#f1f5f9',
      mutedForeground: '#64748b',
      ring: '#0f172a',
      brand: '#0f172a',
      secondaryFixed: '#e2e8f0',
      onSecondaryFixed: '#1e293b',
      primaryContainer: '#e2e8f0',
      onPrimaryContainer: '#1e293b',
    },
    dark: {
      primary: '#f8fafc',
      primaryForeground: '#0f172a',
      secondary: '#f8fafc',
      secondaryForeground: '#0f172a',
      accent: '#1e293b',
      accentForeground: '#f8fafc',
      muted: '#1e293b',
      mutedForeground: '#94a3b8',
      ring: '#cbd5e1',
      brand: '#f8fafc',
      secondaryFixed: '#334155',
      onSecondaryFixed: '#f1f5f9',
      primaryContainer: '#334155',
      onPrimaryContainer: '#f1f5f9',
    },
  },
  {
    id: 'green',
    name: '绿色',
    nameEn: 'Green',
    color: '#16a34a',
    light: {
      primary: '#16a34a',
      primaryForeground: '#f0fdf4',
      secondary: '#16a34a',
      secondaryForeground: '#f0fdf4',
      accent: '#f0fdf4',
      accentForeground: '#14532d',
      muted: '#f1f5f9',
      mutedForeground: '#64748b',
      ring: '#16a34a',
      brand: '#16a34a',
      secondaryFixed: '#dcfce7',
      onSecondaryFixed: '#14532d',
      primaryContainer: '#dcfce7',
      onPrimaryContainer: '#14532d',
    },
    dark: {
      primary: '#22c55e',
      primaryForeground: '#052e16',
      secondary: '#22c55e',
      secondaryForeground: '#052e16',
      accent: '#14532d',
      accentForeground: '#dcfce7',
      muted: '#1e293b',
      mutedForeground: '#94a3b8',
      ring: '#22c55e',
      brand: '#22c55e',
      secondaryFixed: '#14532d',
      onSecondaryFixed: '#dcfce7',
      primaryContainer: '#14532d',
      onPrimaryContainer: '#dcfce7',
    },
  },
  {
    id: 'violet',
    name: '紫罗兰',
    nameEn: 'Violet',
    color: '#7c3aed',
    light: {
      primary: '#7c3aed',
      primaryForeground: '#f5f3ff',
      secondary: '#7c3aed',
      secondaryForeground: '#f5f3ff',
      accent: '#f5f3ff',
      accentForeground: '#4c1d95',
      muted: '#f1f5f9',
      mutedForeground: '#64748b',
      ring: '#7c3aed',
      brand: '#7c3aed',
      secondaryFixed: '#ede9fe',
      onSecondaryFixed: '#4c1d95',
      primaryContainer: '#ede9fe',
      onPrimaryContainer: '#4c1d95',
    },
    dark: {
      primary: '#8b5cf6',
      primaryForeground: '#1e1b4b',
      secondary: '#8b5cf6',
      secondaryForeground: '#1e1b4b',
      accent: '#4c1d95',
      accentForeground: '#ede9fe',
      muted: '#1e293b',
      mutedForeground: '#94a3b8',
      ring: '#8b5cf6',
      brand: '#8b5cf6',
      secondaryFixed: '#4c1d95',
      onSecondaryFixed: '#ede9fe',
      primaryContainer: '#4c1d95',
      onPrimaryContainer: '#ede9fe',
    },
  },
  {
    id: 'orange',
    name: '橙色',
    nameEn: 'Orange',
    color: '#ea580c',
    light: {
      primary: '#ea580c',
      primaryForeground: '#fff7ed',
      secondary: '#ea580c',
      secondaryForeground: '#fff7ed',
      accent: '#fff7ed',
      accentForeground: '#9a3412',
      muted: '#f1f5f9',
      mutedForeground: '#64748b',
      ring: '#ea580c',
      brand: '#ea580c',
      secondaryFixed: '#ffedd5',
      onSecondaryFixed: '#9a3412',
      primaryContainer: '#ffedd5',
      onPrimaryContainer: '#9a3412',
    },
    dark: {
      primary: '#f97316',
      primaryForeground: '#431407',
      secondary: '#f97316',
      secondaryForeground: '#431407',
      accent: '#9a3412',
      accentForeground: '#ffedd5',
      muted: '#1e293b',
      mutedForeground: '#94a3b8',
      ring: '#f97316',
      brand: '#f97316',
      secondaryFixed: '#9a3412',
      onSecondaryFixed: '#ffedd5',
      primaryContainer: '#9a3412',
      onPrimaryContainer: '#ffedd5',
    },
  },
  {
    id: 'rose',
    name: '玫红',
    nameEn: 'Rose',
    color: '#e11d48',
    light: {
      primary: '#e11d48',
      primaryForeground: '#fff1f2',
      secondary: '#e11d48',
      secondaryForeground: '#fff1f2',
      accent: '#fff1f2',
      accentForeground: '#9f1239',
      muted: '#f1f5f9',
      mutedForeground: '#64748b',
      ring: '#e11d48',
      brand: '#e11d48',
      secondaryFixed: '#ffe4e6',
      onSecondaryFixed: '#9f1239',
      primaryContainer: '#ffe4e6',
      onPrimaryContainer: '#9f1239',
    },
    dark: {
      primary: '#f43f5e',
      primaryForeground: '#4c0519',
      secondary: '#f43f5e',
      secondaryForeground: '#4c0519',
      accent: '#9f1239',
      accentForeground: '#ffe4e6',
      muted: '#1e293b',
      mutedForeground: '#94a3b8',
      ring: '#f43f5e',
      brand: '#f43f5e',
      secondaryFixed: '#9f1239',
      onSecondaryFixed: '#ffe4e6',
      primaryContainer: '#9f1239',
      onPrimaryContainer: '#ffe4e6',
    },
  },
  {
    id: 'red',
    name: '红色',
    nameEn: 'Red',
    color: '#dc2626',
    light: {
      primary: '#dc2626',
      primaryForeground: '#fef2f2',
      secondary: '#dc2626',
      secondaryForeground: '#fef2f2',
      accent: '#fef2f2',
      accentForeground: '#991b1b',
      muted: '#f1f5f9',
      mutedForeground: '#64748b',
      ring: '#dc2626',
      brand: '#dc2626',
      secondaryFixed: '#fee2e2',
      onSecondaryFixed: '#991b1b',
      primaryContainer: '#fee2e2',
      onPrimaryContainer: '#991b1b',
    },
    dark: {
      primary: '#ef4444',
      primaryForeground: '#450a0a',
      secondary: '#ef4444',
      secondaryForeground: '#450a0a',
      accent: '#991b1b',
      accentForeground: '#fee2e2',
      muted: '#1e293b',
      mutedForeground: '#94a3b8',
      ring: '#ef4444',
      brand: '#ef4444',
      secondaryFixed: '#991b1b',
      onSecondaryFixed: '#fee2e2',
      primaryContainer: '#991b1b',
      onPrimaryContainer: '#fee2e2',
    },
  },
  {
    id: 'teal',
    name: '青色',
    nameEn: 'Teal',
    color: '#0d9488',
    light: {
      primary: '#0d9488',
      primaryForeground: '#f0fdfa',
      secondary: '#0d9488',
      secondaryForeground: '#f0fdfa',
      accent: '#f0fdfa',
      accentForeground: '#115e59',
      muted: '#f1f5f9',
      mutedForeground: '#64748b',
      ring: '#0d9488',
      brand: '#0d9488',
      secondaryFixed: '#ccfbf1',
      onSecondaryFixed: '#115e59',
      primaryContainer: '#ccfbf1',
      onPrimaryContainer: '#115e59',
    },
    dark: {
      primary: '#14b8a6',
      primaryForeground: '#042f2e',
      secondary: '#14b8a6',
      secondaryForeground: '#042f2e',
      accent: '#115e59',
      accentForeground: '#ccfbf1',
      muted: '#1e293b',
      mutedForeground: '#94a3b8',
      ring: '#14b8a6',
      brand: '#14b8a6',
      secondaryFixed: '#115e59',
      onSecondaryFixed: '#ccfbf1',
      primaryContainer: '#115e59',
      onPrimaryContainer: '#ccfbf1',
    },
  },
  {
    id: 'yellow',
    name: '黄色',
    nameEn: 'Yellow',
    color: '#ca8a04',
    light: {
      primary: '#ca8a04',
      primaryForeground: '#fefce8',
      secondary: '#ca8a04',
      secondaryForeground: '#fefce8',
      accent: '#fefce8',
      accentForeground: '#854d0e',
      muted: '#f1f5f9',
      mutedForeground: '#64748b',
      ring: '#ca8a04',
      brand: '#ca8a04',
      secondaryFixed: '#fef9c3',
      onSecondaryFixed: '#854d0e',
      primaryContainer: '#fef9c3',
      onPrimaryContainer: '#854d0e',
    },
    dark: {
      primary: '#eab308',
      primaryForeground: '#422006',
      secondary: '#eab308',
      secondaryForeground: '#422006',
      accent: '#854d0e',
      accentForeground: '#fef9c3',
      muted: '#1e293b',
      mutedForeground: '#94a3b8',
      ring: '#eab308',
      brand: '#eab308',
      secondaryFixed: '#854d0e',
      onSecondaryFixed: '#fef9c3',
      primaryContainer: '#854d0e',
      onPrimaryContainer: '#fef9c3',
    },
  },
  // —— 高级原色（独立栏目） ——
  {
    id: 'premium-ink-mist',
    name: '黑+透白',
    nameEn: 'Ink & Mist',
    color: '#47C86D',
    colors: ['#080808', '#DADADB', '#47C86D'],
    group: 'premium',
    ...premiumTokens('#47C86D', '#DADADB', '#080808'),
  },
  {
    id: 'premium-mist-forest',
    name: '雾绿+森林绿',
    nameEn: 'Mist & Forest',
    color: '#1B412D',
    colors: ['#DDE7DF', '#1B412D', '#47C86D'],
    group: 'premium',
    ...premiumTokens('#1B412D', '#DDE7DF', '#1B412D'),
  },
  {
    id: 'premium-cool-crimson',
    name: '冷白+正红',
    nameEn: 'Cool & Crimson',
    color: '#D71019',
    colors: ['#EBECEE', '#BCBBBF', '#D71019'],
    group: 'premium',
    ...premiumTokens('#D71019', '#EBECEE', '#BCBBBF'),
  },
  {
    id: 'premium-ash-white',
    name: '浅灰+纯白',
    nameEn: 'Ash & White',
    color: '#D0D0D0',
    colors: ['#D0D0D0', '#FFFFFF'],
    group: 'premium',
    ...premiumTokens('#D0D0D0', '#FFFFFF', '#8A8A8A'),
  },
  {
    id: 'premium-silver-fog',
    name: '银灰+雾白',
    nameEn: 'Silver & Fog',
    color: '#DBE1E4',
    colors: ['#DBE1E4', '#F2F7F8'],
    group: 'premium',
    ...premiumTokens('#DBE1E4', '#F2F7F8', '#8A9499'),
  },
  {
    id: 'premium-ice-blush',
    name: '冰白+柠檬黄',
    nameEn: 'Ice & Blush',
    color: '#FDA2A2',
    colors: ['#F0F1F6', '#C2CADD', '#FDA2A2'],
    group: 'premium',
    ...premiumTokens('#FDA2A2', '#F0F1F6', '#C2CADD'),
  },
  {
    id: 'premium-slate-orange',
    name: '深蓝灰+亮橙',
    nameEn: 'Slate & Orange',
    color: '#F2743A',
    colors: ['#263844', '#A0A1A3', '#F2743A'],
    group: 'premium',
    ...premiumTokens('#F2743A', '#A0A1A3', '#263844'),
  },
  {
    id: 'premium-ink-acid',
    name: '墨绿+酸绿',
    nameEn: 'Ink & Acid',
    color: '#58B04B',
    colors: ['#062320', '#B4B9B4', '#58B04B'],
    group: 'premium',
    ...premiumTokens('#58B04B', '#B4B9B4', '#062320'),
  },
  {
    id: 'premium-charcoal-lime',
    name: '炭黑+酸黄绿',
    nameEn: 'Charcoal & Lime',
    color: '#E1FD09',
    colors: ['#0F0F0F', '#282828', '#E1FD09'],
    group: 'premium',
    ...premiumTokens('#E1FD09', '#282828', '#0F0F0F'),
  },
  {
    id: 'premium-warm-ink',
    name: '暖白+黑',
    nameEn: 'Warm & Ink',
    color: '#190300',
    colors: ['#FFF8F2', '#190300'],
    group: 'premium',
    ...premiumTokens('#190300', '#FFF8F2', '#190300'),
  },
]

/** 标准 shadcn 色系预设。 */
export const standardThemePalettes = themePalettes.filter(
  (item) => (item.group ?? 'standard') === 'standard'
)

/** 高级原色预设。 */
export const premiumThemePalettes = themePalettes.filter(
  (item) => item.group === 'premium'
)

export function paletteById(id: string) {
  return themePalettes.find((item) => item.id === id)
}
