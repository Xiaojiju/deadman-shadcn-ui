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

/** 按编码拉取的字典树节点。 */
export interface DictTreeItem {
  id: string
  itemCode: string
  itemLabel: string
  itemValue?: string
  status: number
  children?: DictTreeItem[]
}

/** 业务下拉选项。value 优先用字典项业务取值，便于和已保存字段对齐。 */
export interface DictOption {
  label: string
  value: string
}

/** 流程模型「所属类别」字典组编码。 */
export const PROCESS_FLOW_CATEGORY_CODE = 'process_flow_category'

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
  /** 按字典组编码读取树；enabledOnly 为 true 时只返回启用项。 */
  treeByCode: (groupCode: string, enabledOnly = true) =>
    request<DictTreeItem[]>(
      `/api/dict-groups/by-code/${encodeURIComponent(groupCode)}/tree?enabledOnly=${enabledOnly}`
    ),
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

/**
 * 按字典组编码读取启用项，并展平为下拉选项。
 * 展示用 itemLabel，提交用 itemValue（缺省回退到标签或编码）。
 */
export function listEnabledDictOptions(groupCode: string) {
  return dictGroupsApi
    .treeByCode(groupCode, true)
    .then((tree) => flattenEnabledDictOptions(tree, []))
}

function flattenEnabledDictOptions(
  nodes: DictTreeItem[] | undefined,
  into: DictOption[]
) {
  for (const node of nodes ?? []) {
    if (node.status !== 0) {
      const value = (node.itemValue || node.itemLabel || node.itemCode || '').trim()
      const label = (node.itemLabel || value).trim()
      if (value) into.push({ label, value })
    }
    flattenEnabledDictOptions(node.children, into)
  }
  return into
}
