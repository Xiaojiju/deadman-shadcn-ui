import { describe, expect, it } from 'vitest'
import {
  defaultAppearance,
  hexToHsl,
  normalizeHex,
  presetByColor,
  themePresets,
} from './appearance'

describe('appearance helpers', () => {
  it('uses the appearance-page preset names and colors', () => {
    expect(themePresets.map((item) => [item.name, item.color])).toEqual([
      ['经典商务蓝', '#2563eb'],
      ['极光翡翠绿', '#059669'],
      ['紫罗兰雅致', '#7c3aed'],
      ['晚霞琥珀橙', '#d97706'],
      ['典雅黑曜石', '#0f172a'],
      ['玫红科技感', '#e11d48'],
    ])
    expect(defaultAppearance.preset).toBe('classic-blue')
    expect(defaultAppearance.brandColor).toBe('#2563eb')
    expect(defaultAppearance.density).toBe('comfortable')
    expect(defaultAppearance.cornerRadius).toBe(8)
  })

  it('maps canvas preset colors', () => {
    expect(presetByColor('#2563eb')).toBe('classic-blue')
    expect(presetByColor('#0F172A')).toBe('obsidian')
    expect(presetByColor('#7c3aed')).toBe('violet')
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
