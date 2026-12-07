import { downloadFile, request, uploadFile } from '@/api/http'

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
  createTime?: string | null
}

export type FileListQuery = {
  current?: number
  size?: number
  keyword?: string
  bizType?: string
  contentType?: string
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
  async upload(file: File, bizType = 'document') {
    return uploadFile(file, bizType)
  },
  download(id: string, filename: string) {
    return downloadFile(`/api/files/${id}/download`, filename)
  },
  remove(id: string) {
    return request<void>(`/api/files/${id}`, 'DELETE')
  },
}
