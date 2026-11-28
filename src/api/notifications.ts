import { avatarUrls, listPages, request } from '@/api/http'

export type NotificationCategory = 'notice' | 'todo'
export type NotificationPriority = 'normal' | 'urgent'
export type SendAudience = 'users' | 'departments' | 'positions' | 'all'

export interface InboxSender {
  id?: string
  code?: string
  name?: string
  username?: string
  avatarFileId?: string
  avatarUrl?: string
  department?: string
  position?: string
}

export interface InboxMessage {
  id: string
  title: string
  body: string
  unread: boolean
  createdAt: string
  senderId?: string
  sender?: InboxSender
  category?: NotificationCategory
  priority?: NotificationPriority
  targetType?: number
  recipientCount?: number
  readCount?: number
  readWithin24hCount?: number
  deliveryRate?: number | null
  readRate?: number | null
  readRate24h?: number | null
}

interface InboxRecord {
  recipientId: string
  title: string
  content: string
  senderUserId?: string | number
  senderUserCode?: string
  senderNickname?: string
  senderUsername?: string
  senderAvatarFileId?: string | number
  senderDepartment?: string
  senderPosition?: string
  createTime: string
  readStatus: number
  category?: NotificationCategory
  priority?: NotificationPriority
  targetType?: number
}

interface SentRecord {
  id: string
  title: string
  content: string
  senderUserId?: string
  createTime: string
  deliveredCount?: string | number
  recipientCount?: string | number
  readCount?: string | number
  readWithin24hCount?: string | number
  deliveryRate?: number | null
  readRate?: number | null
  readRate24h?: number | null
  category?: NotificationCategory
  priority?: NotificationPriority
  targetType?: number
}

export interface SendDraft {
  title: string
  content: string
  audience: SendAudience
  userIds?: string[]
  departmentIds?: string[]
  positionIds?: string[]
  category?: NotificationCategory
  priority?: NotificationPriority
  structuredContent?: string
}

export interface NotificationDraft {
  id: string
  title: string
  content: string
  targetType?: number
  targetPayloadJson?: string | null
  senderUserId?: string
  structuredContent?: string | null
  category?: NotificationCategory
  priority?: NotificationPriority
  status?: string
  createTime: string
  updateTime?: string
}

export interface SaveDraftPayload {
  title?: string
  content?: string
  audience: SendAudience
  userIds?: string[]
  departmentIds?: string[]
  positionIds?: string[]
  category?: NotificationCategory
  priority?: NotificationPriority
  structuredContent?: string
}

export interface SentStats {
  sentCount: number
  coverageCount: number
  averageDeliveryRate: number | null
  readRate24h: number | null
}

const targetTypeOf: Record<SendAudience, number> = {
  users: 1,
  departments: 2,
  positions: 3,
  all: 4,
}

function asNumber(value: string | number | null | undefined) {
  if (value == null || value === '') return undefined
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

export const inboxApi = {
  async list(filters?: {
    readStatus?: 0 | 1
    category?: NotificationCategory
  }): Promise<InboxMessage[]> {
    const records = await listPages<InboxRecord>(
      '/api/notifications/inbox',
      filters
    )
    const avatars = await avatarUrls(
      records.map((record) =>
        record.senderAvatarFileId == null
          ? undefined
          : String(record.senderAvatarFileId)
      )
    )
    return records.map((record) => {
      const senderId =
        record.senderUserId == null ? undefined : String(record.senderUserId)
      const avatarFileId =
        record.senderAvatarFileId == null
          ? undefined
          : String(record.senderAvatarFileId)
      return {
        id: record.recipientId,
        title: record.title,
        body: record.content,
        unread: record.readStatus === 0,
        createdAt: record.createTime,
        senderId,
        sender: senderId
          ? {
              id: senderId,
              code: record.senderUserCode,
              name: record.senderNickname,
              username: record.senderUsername,
              avatarFileId,
              avatarUrl: avatarFileId
                ? avatars.get(avatarFileId)
                : undefined,
              department: record.senderDepartment,
              position: record.senderPosition,
            }
          : undefined,
        category: record.category,
        priority: record.priority,
        targetType: record.targetType,
      }
    })
  },
  async sent(filters?: {
    keyword?: string
    category?: NotificationCategory
    targetType?: number
  }): Promise<InboxMessage[]> {
    const records = await listPages<SentRecord>(
      '/api/notifications/sent',
      filters
    )
    return records.map((record) => ({
      id: record.id,
      title: record.title,
      body: record.content,
      unread: false,
      createdAt: record.createTime,
      senderId: record.senderUserId,
      category: record.category,
      priority: record.priority,
      targetType: record.targetType,
      recipientCount: asNumber(record.recipientCount ?? record.deliveredCount),
      readCount: asNumber(record.readCount),
      readWithin24hCount: asNumber(record.readWithin24hCount),
      deliveryRate: record.deliveryRate ?? null,
      readRate: record.readRate ?? null,
      readRate24h: record.readRate24h ?? null,
    }))
  },
  stats: () => request<SentStats>('/api/notifications/sent/stats'),
  send: (draft: SendDraft) =>
    request('/api/notifications/send', 'POST', {
      title: draft.title.trim(),
      content: draft.content.trim() || draft.title.trim(),
      targetType: targetTypeOf[draft.audience],
      userIds: draft.audience === 'users' ? draft.userIds : undefined,
      departmentIds:
        draft.audience === 'departments' ? draft.departmentIds : undefined,
      positionIds:
        draft.audience === 'positions' ? draft.positionIds : undefined,
      category: draft.category ?? 'notice',
      priority: draft.priority ?? 'normal',
      structuredContent: draft.structuredContent,
    }),
  sendDraft: (id: string, draft: SendDraft) =>
    request(`/api/notifications/drafts/${id}/send`, 'POST', {
      title: draft.title.trim(),
      content: draft.content.trim() || draft.title.trim(),
      targetType: targetTypeOf[draft.audience],
      userIds: draft.audience === 'users' ? draft.userIds : undefined,
      departmentIds:
        draft.audience === 'departments' ? draft.departmentIds : undefined,
      positionIds:
        draft.audience === 'positions' ? draft.positionIds : undefined,
      category: draft.category ?? 'notice',
      priority: draft.priority ?? 'normal',
      structuredContent: draft.structuredContent,
    }),
  async drafts(keyword?: string): Promise<NotificationDraft[]> {
    return listPages<NotificationDraft>('/api/notifications/drafts', {
      keyword,
    })
  },
  getDraft: (id: string) =>
    request<NotificationDraft>(`/api/notifications/drafts/${id}`),
  saveDraft: (payload: SaveDraftPayload, id?: string) => {
    const body = {
      title: payload.title?.trim() || undefined,
      content: payload.content ?? '',
      targetType: targetTypeOf[payload.audience],
      userIds: payload.audience === 'users' ? payload.userIds : undefined,
      departmentIds:
        payload.audience === 'departments' ? payload.departmentIds : undefined,
      positionIds:
        payload.audience === 'positions' ? payload.positionIds : undefined,
      category: payload.category ?? 'notice',
      priority: payload.priority ?? 'normal',
      structuredContent: payload.structuredContent,
    }
    return id
      ? request<NotificationDraft>(`/api/notifications/drafts/${id}`, 'PUT', body)
      : request<NotificationDraft>('/api/notifications/drafts', 'POST', body)
  },
  deleteDraft: (id: string) =>
    request<void>(`/api/notifications/drafts/${id}`, 'DELETE'),
  setRead: (id: string, read: boolean) =>
    request(
      `/api/notifications/inbox/${id}/${read ? 'read' : 'unread'}`,
      'POST'
    ),
  markAllRead: () => request('/api/notifications/inbox/read-all', 'POST'),
  async remove(ids: string[]) {
    for (let offset = 0; offset < ids.length; offset += 100) {
      await request('/api/notifications/inbox/delete', 'POST', {
        recipientIds: ids.slice(offset, offset + 100),
      })
    }
  },
}
