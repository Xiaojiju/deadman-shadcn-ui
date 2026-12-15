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

export interface InboxPageQuery {
  current?: number
  size?: number
  readStatus?: 0 | 1
  category?: NotificationCategory
  keyword?: string
}

export interface InboxPage {
  records: InboxMessage[]
  total: number
  current: number
  size: number
}

/** 收件箱角标 / Tab 统计（不拉列表） */
export interface InboxStats {
  total: number
  unread: number
  notice: number
  todo: number
  unreadNotice: number
  unreadTodo: number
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

function toQuery(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

async function mapInboxRecords(records: InboxRecord[]): Promise<InboxMessage[]> {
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
            avatarUrl: avatarFileId ? avatars.get(avatarFileId) : undefined,
            department: record.senderDepartment,
            position: record.senderPosition,
          }
        : undefined,
      category: record.category,
      priority: record.priority,
      targetType: record.targetType,
    }
  })
}

export const inboxApi = {
  /**
   * 收件箱真分页（单页请求，勿再拉全量）。
   */
  async page(query: InboxPageQuery = {}): Promise<InboxPage> {
    const page = await request<{
      records: InboxRecord[]
      total: string | number
      current?: string | number
      size?: string | number
    }>(
      `/api/notifications/inbox${toQuery({
        current: query.current ?? 1,
        size: query.size ?? 10,
        readStatus: query.readStatus,
        category: query.category,
        keyword: query.keyword?.trim() || undefined,
      })}`
    )
    return {
      records: await mapInboxRecords(page.records ?? []),
      total: Number(page.total) || 0,
      current: Number(page.current) || query.current || 1,
      size: Number(page.size) || query.size || 10,
    }
  },
  /** 未读条数（角标轻量轮询） */
  unreadCount: () => request<number>('/api/notifications/inbox/unread-count'),
  /** Tab / 角标分类统计 */
  inboxStats: () => request<InboxStats>('/api/notifications/inbox/stats'),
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
