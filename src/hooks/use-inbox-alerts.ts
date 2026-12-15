import { useEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { readSession } from '@/api/auth'
import {
  inboxApi,
  type InboxStats,
  type NotificationCategory,
} from '@/api/notifications'
import { useAppearance } from '@/components/providers/appearance-context'

type InboxPushPayload = {
  notificationId?: string | number
  title?: string
  content?: string
  category?: NotificationCategory | string
  priority?: string
  createTime?: string
}

type WsEnvelope = {
  messageType?: string
  payload?: InboxPushPayload
}

type AlertPrefs = {
  org: boolean
  workflow: boolean
  toast: boolean
  sound: boolean
}

function channelAllowed(category: string | undefined, prefs: AlertPrefs) {
  if (category === 'todo') return prefs.workflow
  if (category === 'notice') return prefs.org
  return true
}

function visibleUnread(
  stats: InboxStats | undefined,
  prefs: Pick<AlertPrefs, 'org' | 'workflow'>
) {
  if (!stats) return 0
  let count = 0
  if (prefs.org) count += Number(stats.unreadNotice) || 0
  if (prefs.workflow) count += Number(stats.unreadTodo) || 0
  const categorized =
    (Number(stats.unreadNotice) || 0) + (Number(stats.unreadTodo) || 0)
  const other = Math.max(0, (Number(stats.unread) || 0) - categorized)
  return count + other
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

function inboxWsUrl(token: string) {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/inbox?token=${encodeURIComponent(token)}`
}

/**
 * 收件角标与实时提醒：统计接口轻量轮询 + `/ws/inbox` 推送，不再拉取全量收件列表。
 */
export function useInboxAlerts() {
  const { t } = useTranslation()
  const { prefs } = useAppearance()
  const queryClient = useQueryClient()
  const session = readSession()
  const seenRef = useRef<Set<string>>(new Set())
  const prefsRef = useRef(prefs)
  const tRef = useRef(t)
  prefsRef.current = prefs
  tRef.current = t

  const stats = useQuery({
    queryKey: ['inbox-stats'],
    queryFn: inboxApi.inboxStats,
    retry: false,
    enabled: Boolean(session),
    refetchInterval: 30_000,
  })

  useEffect(() => {
    if (!session?.accessToken) return

    let closed = false
    let socket: WebSocket | undefined
    let reconnectTimer: number | undefined

    const refreshCounts = () => {
      void queryClient.invalidateQueries({ queryKey: ['inbox-stats'] })
      void queryClient.invalidateQueries({ queryKey: ['inbox'] })
    }

    const handlePush = (payload: InboxPushPayload) => {
      const key = String(
        payload.notificationId ??
          `${payload.title ?? ''}:${payload.createTime ?? Date.now()}`
      )
      if (seenRef.current.has(key)) return
      seenRef.current.add(key)
      refreshCounts()
      const current = prefsRef.current
      if (!channelAllowed(payload.category, current)) return
      if (current.toast) {
        toast.message(payload.title || tRef.current('messages.centerTitle'), {
          description: tRef.current('settings.alertToastDesc'),
          action: {
            label: tRef.current('settings.openInbox'),
            onClick: () => {
              window.location.assign('/messages/inbox')
            },
          },
        })
      }
      if (current.sound) playAlertTone()
    }

    const connect = () => {
      if (closed) return
      socket = new WebSocket(inboxWsUrl(session.accessToken))
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as WsEnvelope
          if (message.messageType !== 'INBOX_NOTIFICATION') return
          handlePush(message.payload ?? {})
        } catch {
          // 忽略非 JSON 心跳等
        }
      }
      socket.onclose = () => {
        if (closed) return
        reconnectTimer = window.setTimeout(connect, 5_000)
      }
      socket.onerror = () => {
        socket?.close()
      }
    }

    connect()
    return () => {
      closed = true
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      socket?.close()
    }
  }, [session?.accessToken, queryClient])

  const rawUnread = Number(stats.data?.unread) || 0
  const unread = visibleUnread(stats.data, prefs)

  return {
    unread,
    rawUnread,
    stats: stats.data,
  }
}
