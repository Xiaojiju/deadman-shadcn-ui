import { isResultOk, type Result } from '@/lib/result'
import { readSession, readStoredSession, signOut } from './auth'

export async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown
): Promise<T> {
  const session = readSession()
  const previous = session ?? readStoredSession()
  const multipart = body instanceof FormData
  const response = await fetch(path, {
    method,
    headers: {
      ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}),
      ...(body !== undefined && !multipart
        ? { 'Content-Type': 'application/json' }
        : {}),
    },
    body:
      body === undefined ? undefined : multipart ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  })
  const current = response.status === 401 ? readStoredSession() : undefined
  if (
    previous &&
    current &&
    previous.accessToken === current.accessToken &&
    response.status === 401
  ) {
    signOut()
    const next = new URLSearchParams({ next: window.location.hash.slice(1) })
    window.location.replace(`#/login?${next}`)
  }
  const result = (await response.json().catch(() => null)) as Result<T> | null
  if (!response.ok || !isResultOk(result) || !result) {
    throw new Error(result?.msg || `请求失败（HTTP ${response.status}）`)
  }
  return result.data
}

/** 拉取需要登录态的二进制内容（预览 / 下载共用）。 */
export async function fetchAuthorizedBlob(path: string) {
  const session = readSession()
  const previous = session ?? readStoredSession()
  const response = await fetch(path, {
    headers: session ? { Authorization: `Bearer ${session.accessToken}` } : {},
    signal: AbortSignal.timeout(60_000),
  })
  const current = response.status === 401 ? readStoredSession() : undefined
  if (
    previous &&
    current &&
    previous.accessToken === current.accessToken &&
    response.status === 401
  ) {
    signOut()
    const next = new URLSearchParams({ next: window.location.hash.slice(1) })
    window.location.replace(`#/login?${next}`)
  }
  if (!response.ok) {
    const result = (await response.json().catch(() => null)) as {
      msg?: string
    } | null
    throw new Error(result?.msg || `请求失败（HTTP ${response.status}）`)
  }
  return response.blob()
}

/** 下载需要登录态的文件（CSV 等），失败时抛出后端文案。 */
export async function downloadFile(path: string, filename: string) {
  const blob = await fetchAuthorizedBlob(path)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function listPages<T>(
  path: string,
  query?: Record<string, string | number | undefined>
) {
  const records: T[] = []
  const size = 100
  for (let current = 1; ; current++) {
    const params = new URLSearchParams({
      current: String(current),
      size: String(size),
    })
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== '') params.set(key, String(value))
      }
    }
    const separator = path.includes('?') ? '&' : '?'
    const page = await request<{ records: T[]; total: string | number }>(
      `${path}${separator}${params}`
    )
    records.push(...page.records)
    if (!page.records.length || records.length >= Number(page.total)) {
      return records
    }
  }
}

export async function uploadAvatar(source: string | undefined) {
  if (!source?.startsWith('data:')) return undefined
  const blob = await (await fetch(source)).blob()
  const form = new FormData()
  form.append('file', blob, `avatar.${blob.type.split('/')[1] || 'png'}`)
  form.append('bizType', 'avatar')
  return (await request<{ id: string }>('/api/files/upload', 'POST', form)).id
}

/** 上传通用文件，返回持久可访问 URL（站内信配图等） */
export async function uploadFile(
  file: File,
  bizType = 'banner',
  options?: { accessLevel?: string; watermarkEnabled?: boolean }
): Promise<{ id: string; accessUrl: string }> {
  const form = new FormData()
  form.append('file', file, file.name)
  form.append('bizType', bizType)
  if (options?.accessLevel) form.append('accessLevel', options.accessLevel)
  if (options?.watermarkEnabled != null) {
    form.append('watermarkEnabled', String(options.watermarkEnabled))
  }
  const meta = await request<{ id: string; accessUrl?: string | null }>(
    '/api/files/upload',
    'POST',
    form
  )
  const id = String(meta.id)
  if (meta.accessUrl) return { id, accessUrl: meta.accessUrl }
  const resolved = await request<{ accessUrl: string }>(`/api/files/${id}/url`)
  return { id, accessUrl: resolved.accessUrl }
}

export async function avatarUrls(ids: (string | undefined)[]) {
  const fileIds = [...new Set(ids.filter((id): id is string => Boolean(id)))]
  const urls = new Map<string, string>()
  for (let offset = 0; offset < fileIds.length; offset += 200) {
    const result = await request<{ fileId: string; accessUrl: string }[]>(
      '/api/files/urls',
      'POST',
      { fileIds: fileIds.slice(offset, offset + 200) }
    ).catch(() => [])
    for (const file of result) urls.set(file.fileId, file.accessUrl)
  }
  return urls
}
