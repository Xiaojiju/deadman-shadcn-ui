import { describe, expect, it } from 'vitest'
import {
  defaultAppearance,
  hexToHsl,
  normalizeHex,
  premiumThemePresets,
  presetByColor,
  standardThemePresets,
  themePresets,
} from './appearance'
import {
  normalizeThemeTokens,
  paletteById,
  tokensFromBrand,
} from './theme-palettes'

function luminance(hex: string) {
  const value = hex.replace('#', '')
  const r = parseInt(value.slice(0, 2), 16) / 255
  const g = parseInt(value.slice(2, 4), 16) / 255
  const b = parseInt(value.slice(4, 6), 16) / 255
  const toLin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b)
}

function contrast(a: string, b: string) {
  const l1 = luminance(a)
  const l2 = luminance(b)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

describe('appearance helpers', () => {
  it('exposes shadcn theme presets', () => {
    expect(standardThemePresets.map((item) => item.id)).toEqual([
      'blue',
      'zinc',
      'slate',
      'green',
      'violet',
      'orange',
      'rose',
      'red',
      'teal',
      'yellow',
    ])
    expect(defaultAppearance.preset).toBe('blue')
    expect(defaultAppearance.brandColor).toBe('#2563eb')
    expect(defaultAppearance.density).toBe('comfortable')
    expect(defaultAppearance.cornerRadius).toBe(8)
    expect(defaultAppearance.gridBackground).toBe(false)
    expect(defaultAppearance.happyMode).toBe(false)
  })

  it('exposes premium primary palettes as a separate group', () => {
    expect(premiumThemePresets).toHaveLength(10)
    expect(premiumThemePresets.every((item) => item.group === 'premium')).toBe(
      true
    )
    expect(premiumThemePresets.map((item) => item.id)).toEqual([
      'premium-ink-mist',
      'premium-mist-forest',
      'premium-cool-crimson',
      'premium-ash-white',
      'premium-silver-fog',
      'premium-ice-blush',
      'premium-slate-orange',
      'premium-ink-acid',
      'premium-charcoal-lime',
      'premium-warm-ink',
    ])
    expect(themePresets.length).toBe(
      standardThemePresets.length + premiumThemePresets.length
    )
  })

  it('maps preset colors', () => {
    expect(presetByColor('#2563eb')).toBe('blue')
    expect(presetByColor('#0F172A')).toBe('slate')
    expect(presetByColor('#7c3aed')).toBe('violet')
    expect(presetByColor('#47C86D')).toBe('premium-ink-mist')
    expect(presetByColor('#123456')).toBe('custom')
  })

  it('normalizes hex to lowercase canvas form', () => {
    expect(normalizeHex('#2563EB')).toBe('#2563eb')
    expect(normalizeHex('#0F172A')).toBe('#0f172a')
  })

  it('converts hex to hsl components', () => {
    expect(hexToHsl('#2563eb')).toBe('221 83% 53%')
  })

  it('keeps brand text readable after theme normalize in light and dark', () => {
    const tricky = [
      'premium-ash-white',
      'premium-silver-fog',
      'premium-charcoal-lime',
      'premium-warm-ink',
      'premium-mist-forest',
      'yellow',
    ]
    for (const id of tricky) {
      const palette = paletteById(id)
      expect(palette).toBeTruthy()
      const light = normalizeThemeTokens(palette!.light, 'light')
      const dark = normalizeThemeTokens(palette!.dark, 'dark')
      expect(contrast(light.primary, '#f8f9ff')).toBeGreaterThanOrEqual(4.5)
      expect(contrast(dark.primary, '#090d16')).toBeGreaterThanOrEqual(4.5)
      expect(light.muted).toBe('#f1f5f9')
      expect(dark.muted).toBe('#1e293b')
    }
  })

  it('normalizes custom brand tokens for contrast', () => {
    const pale = normalizeThemeTokens(tokensFromBrand('#d0d0d0', 'light'), 'light')
    const ink = normalizeThemeTokens(tokensFromBrand('#190300', 'dark'), 'dark')
    expect(contrast(pale.primary, '#f8f9ff')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(ink.primary, '#090d16')).toBeGreaterThanOrEqual(4.5)
  })
})
