import { useEffect, useRef } from 'react'
import { burstFireworks } from '@/lib/fireworks'

/**
 * 开心模式：点击按钮时在点击位置绽放烟花。
 */
export function HappyModeEffects({ enabled }: { enabled: boolean }) {
  const wasEnabled = useRef<boolean | null>(null)

  useEffect(() => {
    if (!enabled) return

    const onClick = (event: MouseEvent) => {
      if (event.button !== 0) return
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('[data-fireworks-layer],[data-no-fireworks]')) return

      const control = target.closest(
        'button, [role="button"], input[type="submit"], input[type="button"]'
      )
      if (!(control instanceof HTMLElement)) return
      if (
        control.hasAttribute('disabled') ||
        control.getAttribute('aria-disabled') === 'true'
      ) {
        return
      }

      burstFireworks(event.clientX, event.clientY)
    }

    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [enabled])

  useEffect(() => {
    // 首次仅同步本地持久化状态，不放烟花；用户手动打开时再庆祝
    if (wasEnabled.current === null) {
      wasEnabled.current = enabled
      return
    }
    if (enabled && !wasEnabled.current) {
      burstFireworks(window.innerWidth * 0.5, window.innerHeight * 0.42, true)
    }
    wasEnabled.current = enabled
  }, [enabled])

  return null
}
