import { avatarUrls, request } from '@/api/http'

/** 统一分页响应。 */
export type AuditPage<T> = {
  records: T[]
  total: number | string
  current: number | string
  size: number | string
}

/** 管理端变更审计记录。 */
export type AdminChange = {
  id: string
  resourceType: string
  resourceName?: string | null
  resourceCode?: string | null
  /** 操作人标识（多为 userCode） */
  actor?: string | null
  /** 操作人昵称（后端解析） */
  actorNickname?: string | null
  actorAvatarFileId?: string | number | null
  /** 前端解析后的头像 URL */
  actorAvatarUrl?: string
  ip?: string | null
  client?: string | null
  action: string
  changesJson?: string | null
  createTime?: string | null
}

export type AdminChangeQuery = {
  current?: number
  size?: number
  resourceType?: string
  resourceCode?: string
  keyword?: string
  fromTime?: string
  toTime?: string
}

function toQuery(params: AdminChangeQuery) {
  const search = new URLSearchParams()
  if (params.current != null) search.set('current', String(params.current))
  if (params.size != null) search.set('size', String(params.size))
  if (params.resourceType?.trim())
    search.set('resourceType', params.resourceType.trim())
  if (params.resourceCode?.trim())
    search.set('resourceCode', params.resourceCode.trim())
  if (params.keyword?.trim()) search.set('keyword', params.keyword.trim())
  if (params.fromTime?.trim()) search.set('fromTime', params.fromTime.trim())
  if (params.toTime?.trim()) search.set('toTime', params.toTime.trim())
  const text = search.toString()
  return text ? `?${text}` : ''
}

async function withActorAvatars(page: AuditPage<AdminChange>) {
  const avatars = await avatarUrls(
    page.records.map((row) =>
      row.actorAvatarFileId == null ? undefined : String(row.actorAvatarFileId)
    )
  )
  return {
    ...page,
    records: page.records.map((row) => {
      const fileId =
        row.actorAvatarFileId == null ? '' : String(row.actorAvatarFileId)
      return {
        ...row,
        actorAvatarFileId: fileId || null,
        actorAvatarUrl: avatars.get(fileId),
      }
    }),
  }
}

/**
 * 统一审计与职位审计 API。
 */
export const auditApi = {
  async page(query: AdminChangeQuery = {}) {
    const page = await request<AuditPage<AdminChange>>(
      `/api/admin-changes${toQuery(query)}`
    )
    return withActorAvatars(page)
  },
  async position(positionId: string, query: AdminChangeQuery = {}) {
    const page = await request<AuditPage<AdminChange>>(
      `/api/positions/${positionId}/audit${toQuery(query)}`
    )
    return withActorAvatars(page)
  },
}
