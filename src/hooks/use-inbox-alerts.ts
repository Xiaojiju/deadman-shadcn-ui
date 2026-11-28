import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { inboxApi, type InboxMessage } from '@/api/notifications'
import { useAppearance } from '@/components/providers/appearance-provider'

function channelAllowed(
  message: InboxMessage,
  prefs: { org: boolean; workflow: boolean }
) {
  if (message.category === 'todo') return prefs.workflow
  if (message.category === 'notice') return prefs.org
  // 系统/未分类通道始终可提醒
  return true
}

function playAlertTone() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.value = 0.0001
    osc.connect(gain)
    gain.connect(ctx.destination)
    const now = ctx.currentTime
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28)
    osc.start(now)
    osc.stop(now + 0.3)
    window.setTimeout(() => void ctx.close(), 400)
  } catch {
    // 浏览器策略可能拦截自动播放，忽略即可
  }
}

/**
 * 轮询收件箱，按通知规则触发 Toast / 提示音。
 * badge 展示由 AppShell 直接读取 prefs.badge。
 */
export function useInboxAlerts() {
  const { t } = useTranslation()
  const { prefs } = useAppearance()
  const seenRef = useRef<Set<string> | null>(null)
  const inbox = useQuery({
    queryKey: ['inbox'],
    queryFn: () => inboxApi.list(),
    retry: false,
    refetchInterval: 30_000,
  })

  useEffect(() => {
    const rows = inbox.data
    if (!rows) return

    const unread = rows.filter((item) => item.unread)
    if (seenRef.current == null) {
      seenRef.current = new Set(unread.map((item) => item.id))
      return
    }

    const fresh = unread.filter((item) => !seenRef.current!.has(item.id))
    for (const item of fresh) {
      seenRef.current.add(item.id)
      if (!channelAllowed(item, prefs)) continue
      if (prefs.toast) {
        toast.message(item.title, {
          description: t('settings.alertToastDesc'),
          action: {
            label: t('settings.openInbox'),
            onClick: () => {
              window.location.assign('/messages/inbox')
            },
          },
        })
      }
      if (prefs.sound) playAlertTone()
    }

    // 已读消息从 seen 中剔除，便于再次未读时提醒
    const unreadIds = new Set(unread.map((item) => item.id))
    for (const id of [...seenRef.current]) {
      if (!unreadIds.has(id)) seenRef.current.delete(id)
    }
  }, [inbox.data, prefs, t])

  const unreadVisible = (inbox.data ?? []).filter((item) => {
    if (!item.unread) return false
    return channelAllowed(item, prefs)
  }).length

  return {
    unread: unreadVisible,
    rawUnread: (inbox.data ?? []).filter((item) => item.unread).length,
  }
}
