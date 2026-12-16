import { downloadFile, fetchAuthorizedBlob, request, uploadFile } from '@/api/http'

/** 统一分页响应。 */
export type FilePage<T> = {
  records: T[]
  total: number | string
  current: number | string
  size: number | string
}

/** 文件元数据。 */
export type FileMetadata = {
  id: string
  fileCode: string
  originalFilename: string
  contentType?: string | null
  sizeBytes: number
  providerId: string
  accessUrl?: string | null
  bizType?: string | null
  uploaderUserId?: string | null
  /** 上传人展示名（服务端拼接） */
  uploaderNickname?: string | null
  accessLevel?: string | null
  watermarkEnabled?: boolean
  lockCopy?: boolean
  siemAudit?: boolean
  allowedDepartmentIds?: Array<string | number> | null
  allowedRoleIds?: Array<string | number> | null
  createTime?: string | null
}

/** 更新文件访问策略（SIEM 恒开；禁复制已下线，仍传固定值兼容旧后端校验）。 */
export type UpdateFilePolicyPayload = {
  accessLevel: 'L1' | 'L2' | 'L3' | 'L4'
  watermarkEnabled: boolean
  /** 固定 false；兼容仍校验该字段的后端 */
  lockCopy?: boolean
  /** 固定 true；兼容仍校验该字段的后端 */
  siemAudit?: boolean
  allowedDepartmentIds?: string[]
  allowedRoleIds?: string[]
}

/** 上传时可覆盖的策略。 */
export type FileUploadOptions = {
  accessLevel?: 'L1' | 'L2' | 'L3' | 'L4'
  watermarkEnabled?: boolean
}

export type FileListQuery = {
  current?: number
  size?: number
  keyword?: string
  bizType?: string
  contentType?: string
}

/** 目录树节点：业务分类及文件数量。 */
export type FileBizTypeStat = {
  bizType: string
  count: number | string
}

/** 文件目录（系统默认 + 自定义）。 */
export type FileDirectory = {
  id: string
  dirCode: string
  dirName: string
  parentId?: string | null
  remark?: string | null
  systemBuiltin: boolean
  policyMode: 'INHERIT' | 'CUSTOM' | string
  accessLevel?: string | null
  effectiveLevel?: string | null
  allowedDepartmentIds?: Array<string | number> | null
  allowedRoleIds?: Array<string | number> | null
  inheritWatermark: boolean
  sortOrder: number
  fileCount: number | string
  childDirectoryCount?: number | string
  totalSizeBytes?: number | string
  pathLabel: string
  createTime?: string | null
  updateTime?: string | null
}

/** 新建目录请求。 */
export type CreateFileDirectoryPayload = {
  parentId?: string | null
  dirName: string
  remark?: string
  policyMode: 'INHERIT' | 'CUSTOM'
  accessLevel?: 'L1' | 'L2' | 'L3' | 'L4'
  allowedDepartmentIds?: string[]
  allowedRoleIds?: string[]
  inheritWatermark?: boolean
}

/** 更新目录请求（字段与新建一致）。 */
export type UpdateFileDirectoryPayload = CreateFileDirectoryPayload

/** L1 公开分享链接。 */
export type FilePublicLink = {
  fileId: string
  fileCode: string
  publicUrl: string
}

function toQuery(params: FileListQuery) {
  const search = new URLSearchParams()
  if (params.current != null) search.set('current', String(params.current))
  if (params.size != null) search.set('size', String(params.size))
  if (params.keyword?.trim()) search.set('keyword', params.keyword.trim())
  if (params.bizType?.trim()) search.set('bizType', params.bizType.trim())
  if (params.contentType?.trim()) search.set('contentType', params.contentType.trim())
  const text = search.toString()
  return text ? `?${text}` : ''
}

/**
 * 文件管理 API：列表 / 上传 / 下载 / 删除。
 */
export const filesApi = {
  page(query: FileListQuery = {}) {
    return request<FilePage<FileMetadata>>(`/api/files${toQuery(query)}`)
  },
  bizTypes() {
    return request<string[]>('/api/files/biz-types')
  },
  /** 目录树：业务分类及数量统计。 */
  bizTypeStats() {
    return request<FileBizTypeStat[]>('/api/files/biz-type-stats')
  },
  /** 文件目录列表（含系统默认，标记 systemBuiltin）。 */
  directories() {
    return request<FileDirectory[]>('/api/files/directories')
  },
  /** 新建自定义目录。 */
  createDirectory(payload: CreateFileDirectoryPayload) {
    return request<FileDirectory>('/api/files/directories', 'POST', payload)
  },
  /** 更新自定义目录（系统默认目录会被后端拒绝）。 */
  updateDirectory(id: string, payload: UpdateFileDirectoryPayload) {
    return request<FileDirectory>(`/api/files/directories/${id}`, 'PUT', payload)
  },
  /** 删除自定义目录（级联子孙与文件；系统默认目录会被后端拒绝）。 */
  removeDirectory(id: string) {
    return request<void>(`/api/files/directories/${id}`, 'DELETE')
  },
  async upload(file: File, bizType = 'document', options?: FileUploadOptions) {
    return uploadFile(file, bizType, options)
  },
  /** 更新文件访问权限与安全策略。 */
  updatePolicy(id: string, payload: UpdateFilePolicyPayload) {
    return request<FileMetadata>(`/api/files/${id}/policy`, 'PUT', payload)
  },
  /** 生成 L1 公开阅读免密分享链接（非 L1 会被后端拒绝）。 */
  createPublicLink(id: string) {
    return request<FilePublicLink>(`/api/files/${id}/public-link`)
  },
  download(id: string, filename: string) {
    return downloadFile(`/api/files/${id}/download`, filename)
  },
  /** 拉取文件二进制，供预览组件按格式渲染。 */
  fetchBlob(id: string) {
    return fetchAuthorizedBlob(`/api/files/${id}/download`)
  },
  remove(id: string) {
    return request<void>(`/api/files/${id}`, 'DELETE')
  },
}
