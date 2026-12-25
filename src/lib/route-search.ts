/** 读取路由 search 中的非空字符串。 */
function readText(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

/**
 * 去掉 TanStack Router 给字符串 search 包上的 JSON 引号，避免把 `"123"` 当成业务 ID。
 */
function unwrapSearchId(raw: string | undefined) {
  if (!raw) return undefined
  let value = raw.trim()
  for (let i = 0; i < 3; i += 1) {
    if (!(value.startsWith('"') && value.endsWith('"'))) break
    try {
      const parsed: unknown = JSON.parse(value)
      if (typeof parsed !== 'string') break
      value = parsed.trim()
    } catch {
      break
    }
  }
  return value || undefined
}

/**
 * 雪花 ID 超过 JS 安全整数，hash 查询串不能走默认 JSON 数字解析。
 * 优先从地址栏原文读取，避免 ID 被吃掉或带上多余引号。
 */
export function readHashSearchId(key: string, fallback?: unknown) {
  if (typeof window !== 'undefined') {
    const hashQuery = window.location.hash.split('?')[1]
    const fromHash = hashQuery ? new URLSearchParams(hashQuery).get(key) : null
    const unwrapped = unwrapSearchId(fromHash ?? undefined)
    if (unwrapped) return unwrapped
  }
  return unwrapSearchId(readText(fallback))
}
