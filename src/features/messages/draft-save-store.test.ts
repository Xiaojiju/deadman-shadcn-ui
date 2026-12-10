import { describe, expect, it, vi } from 'vitest'
import { createDraftSaveStore } from './draft-save-store'

describe('草稿自动保存', () => {
  it('写入成功后通知订阅者，同一分钟仍写入但不重复通知', () => {
    const write = vi.fn<(draft: string) => void>()
    const time = vi.fn(() => '10:00')
    const store = createDraftSaveStore(write, time)
    const listener = vi.fn(() => store.getSnapshot())
    const unsubscribe = store.subscribe(listener)

    expect(store.getSnapshot()).toBeNull()
    store.save('第一版')
    store.save('第二版')
    expect(write.mock.calls).toEqual([['第一版'], ['第二版']])
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveReturnedWith('10:00')

    unsubscribe()
    time.mockReturnValue('10:01')
    store.save('第三版')
    expect(store.getSnapshot()).toBe('10:01')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('写入失败时保留上一次成功时间，并允许后续写入重试', () => {
    const write = vi.fn<(draft: string) => void>()
    const time = vi.fn(() => '10:00')
    const store = createDraftSaveStore(write, time)
    const listener = vi.fn()
    store.subscribe(listener)

    store.save('第一版')
    time.mockReturnValue('10:01')
    write.mockImplementationOnce(() => {
      throw new Error('存储不可用')
    })
    store.save('第二版')
    expect(store.getSnapshot()).toBe('10:00')
    expect(listener).toHaveBeenCalledTimes(1)

    store.save('第二版')
    expect(store.getSnapshot()).toBe('10:01')
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
