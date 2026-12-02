import { describe, expect, it } from 'vitest'
import {
  defaultAppearance,
  hexToHsl,
  normalizeHex,
  presetByColor,
  themePresets,
} from './appearance'

describe('appearance helpers', () => {
  it('exposes shadcn theme presets', () => {
    expect(themePresets.map((item) => item.id)).toEqual([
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
  })

  it('maps preset colors', () => {
    expect(presetByColor('#2563eb')).toBe('blue')
    expect(presetByColor('#0F172A')).toBe('slate')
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
