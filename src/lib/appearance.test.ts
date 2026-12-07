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
})
