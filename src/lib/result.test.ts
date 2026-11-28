import { describe, expect, it } from 'vitest'
import { isResultOk } from './result'

describe('isResultOk', () => {
  it('accepts business code 0', () => {
    expect(isResultOk({ code: 0, data: true })).toBe(true)
  })

  it('rejects other business codes', () => {
    expect(isResultOk({ code: 200, data: true })).toBe(false)
    expect(isResultOk({ code: 1, msg: 'fail', data: null })).toBe(false)
    expect(isResultOk(null)).toBe(false)
  })
})
