import { request } from '@/api/http'

export interface DictGroup {
  id: string
  groupCode: string
  groupName: string
  maxLevel: number
  remark?: string
  sortOrder: number
  status: number
  /** 系统预设字典组不可编辑/删除 */
  systemBuiltin?: boolean
  itemCount?: number
}

export interface DictItem {
  id: string
  itemCode: string
  itemLabel: string
  itemValue?: string
  parentId?: string | null
  remark?: string
  sortOrder: number
  status: number
  itemLevel?: number
}

export interface DictGroupInput {
  groupCode: string
  groupName: string
  maxLevel: number
  remark?: string
  sortOrder: number
  status: number
}

export interface DictItemInput {
  itemCode: string
  itemLabel: string
  itemValue?: string
  parentId?: string | null
  remark?: string
  sortOrder: number
  status: number
  moveToRoot?: boolean
}

export const dictGroupsApi = {
  list: (keyword?: string) => {
    const query = keyword?.trim()
      ? `?keyword=${encodeURIComponent(keyword.trim())}`
      : ''
    return request<DictGroup[]>(`/api/dict-groups${query}`)
  },
  get: (groupId: string) => request<DictGroup>(`/api/dict-groups/${groupId}`),
  create: (input: DictGroupInput) =>
    request<DictGroup>('/api/dict-groups', 'POST', input),
  update: (groupId: string, input: DictGroupInput) =>
    request<DictGroup>(`/api/dict-groups/${groupId}`, 'PUT', input),
  remove: (groupId: string) =>
    request(`/api/dict-groups/${groupId}`, 'DELETE'),
  items: (groupId: string) =>
    request<DictItem[]>(`/api/dict-groups/${groupId}/items`),
  tree: (groupId: string) =>
    request<DictItem[]>(`/api/dict-groups/${groupId}/tree`),
  createItem: (groupId: string, input: DictItemInput) =>
    request<DictItem>(`/api/dict-groups/${groupId}/items`, 'POST', input),
  updateItem: (groupId: string, itemId: string, input: DictItemInput) =>
    request<DictItem>(
      `/api/dict-groups/${groupId}/items/${itemId}`,
      'PUT',
      input
    ),
  removeItem: (groupId: string, itemId: string) =>
    request(`/api/dict-groups/${groupId}/items/${itemId}`, 'DELETE'),
  refreshCache: (input?: {
    scope?: 'single' | 'all'
    groupCode?: string
    publishMq?: boolean
  }) => request<void>('/api/dict-groups/cache/refresh', 'POST', input ?? {}),
}
