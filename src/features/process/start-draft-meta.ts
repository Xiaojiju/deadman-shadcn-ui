import type { ProcessFormSchema } from '@/features/process/form-schema'
import { isSystemFieldType, isSystemSubmitField } from '@/features/process/form-schema'

const CATEGORY_TONES = [
  'bg-status-info-bg-light text-status-info',
  'bg-status-success-bg-light text-status-success',
  'bg-status-warning-bg-light text-status-warning',
  'bg-secondary-fixed/50 text-secondary',
  'bg-surface-subtle-light text-foreground-muted-light',
] as const

/** 按分类关键词映射卡片图标。 */
export function categoryGlyph(category?: string, title?: string) {
  const hay = `${category ?? ''} ${title ?? ''}`.toLowerCase()
  if (/采购|资产|procure|asset|购物|合同/.test(hay)) return 'shopping_cart_checkout'
  if (/安全|权限|堡垒|防火墙|sec|security/.test(hay)) return 'vpn_key'
  if (/财务|报销|法务|expense/.test(hay)) return 'receipt_long'
  if (/人事|行政|请假|出差|hr|leave/.test(hay)) return 'badge'
  if (/key|特权/.test(hay)) return 'key'
  if (/设备|运维|devices|k8s|服务器/.test(hay)) return 'dns'
  return 'account_tree'
}

/** 分类色板，保持卡片图标与标签色一致。 */
export function categoryTone(category?: string) {
  const text = (category || '').trim()
  if (!text) return CATEGORY_TONES[4]
  let hash = 0
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash + text.charCodeAt(i) * (i + 1)) % CATEGORY_TONES.length
  }
  return CATEGORY_TONES[hash]
}

/** 从草稿表单 JSON 解析对象。 */
export function parseDraftForm(formJson?: string | null): Record<string, unknown> {
  if (!formJson) return {}
  try {
    const parsed = JSON.parse(formJson) as Record<string, unknown>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function isFilled(value: unknown) {
  if (value == null) return false
  if (typeof value === 'string') return value.trim().length > 0
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'object') return Object.keys(value as object).length > 0
  return true
}

function attachmentCountOf(value: unknown) {
  if (!value) return 0
  if (Array.isArray(value)) return value.length
  if (typeof value === 'string') {
    const text = value.trim()
    if (!text) return 0
    try {
      const parsed = JSON.parse(text) as unknown
      if (Array.isArray(parsed)) return parsed.length
    } catch {
      return 1
    }
    return 1
  }
  return 1
}

/** 计算草稿填写进度、附件数、标题与摘要。 */
export function summarizeDraftForm(
  schema: ProcessFormSchema | null,
  values: Record<string, unknown>
) {
  if (!schema) {
    const title = String(values.title ?? '').trim()
    const filled = ['title', 'remark'].filter((key) => isFilled(values[key])).length
    return {
      title,
      filledCount: filled,
      totalCount: 2,
      attachmentCount: 0,
      summaryText: String(values.remark ?? '').trim(),
    }
  }
  const editable = schema.fields.filter(
    (field) => !isSystemFieldType(field.type) || isSystemSubmitField(field.type)
  )
  let filledCount = 0
  let attachmentCount = 0
  const snippets: string[] = []
  let title = ''
  for (const field of editable) {
    const value = values[field.key]
    if (isFilled(value)) filledCount += 1
    if (field.type === 'file') attachmentCount += attachmentCountOf(value)
    if (!title && /title|标题|事由/.test(`${field.key} ${field.label}`)) {
      title = String(value ?? '').trim()
    }
    if (isFilled(value) && snippets.length < 2 && field.type !== 'file') {
      const text = Array.isArray(value) ? value.join(', ') : String(value)
      if (text.trim()) snippets.push(`${field.label}: ${text}`)
    }
  }
  if (!title) {
    const firstText = editable.find(
      (field) =>
        (field.type === 'text' || field.type === 'textarea') &&
        isFilled(values[field.key])
    )
    if (firstText) title = String(values[firstText.key] ?? '').trim()
  }
  return {
    title,
    filledCount,
    totalCount: editable.length,
    attachmentCount,
    summaryText: snippets.join(' · '),
  }
}

/** 相对保存时间。 */
export function formatRelativeTime(
  value: string | null | undefined,
  t: (key: string, options?: Record<string, unknown>) => string,
  parse: (value?: string | null) => Date | null
) {
  const date = parse(value)
  if (!date) return ''
  const diff = Date.now() - date.getTime()
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return t('process.startJustNow')
  if (minutes < 60) return t('process.startMinutesAgo', { count: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('process.startHoursAgo', { count: hours })
  const days = Math.floor(hours / 24)
  return t('process.startDaysAgo', { count: days })
}
