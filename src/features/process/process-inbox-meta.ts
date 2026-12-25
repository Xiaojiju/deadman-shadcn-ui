import type { FlowFormFieldView, FlowTask } from '@/api/process'
import { parseApiDateTime } from '@/lib/utils'
import type { ProcessFormSchema } from '@/features/process/form-schema'

export type UrgencyCode = 'URGENT' | 'IMPORTANT' | 'NORMAL'

type TimelineStepKind = 'approve' | 'addSign' | 'transfer' | 'cc'

/** 识别时间轴任务种类：审批 / 加签 / 转办 / 抄送。 */
export function timelineStepKind(step: {
  taskKind?: string | null
  sourceTaskId?: string | null
  status?: string | null
}): TimelineStepKind {
  const kind = (step.taskKind || '').trim().toUpperCase()
  const status = (step.status || '').trim().toUpperCase()
  if (kind === 'CC' || status.startsWith('CC_')) return 'cc'
  if (status === 'TRANSFERRED') return 'transfer'
  if (step.sourceTaskId) return 'addSign'
  return 'approve'
}

/** 规范化紧急度。 */
export function normalizeUrgency(raw?: string | null): UrgencyCode {
  const value = (raw || '').trim().toUpperCase()
  if (value === 'URGENT' || value === '加急' || value === '紧急阻断')
    return 'URGENT'
  if (value === 'IMPORTANT' || value === '重要' || value === '重要关注') {
    return 'IMPORTANT'
  }
  return 'NORMAL'
}

/** 紧急度排序权重，加急优先。 */
export function urgencyRank(raw?: string | null) {
  const code = normalizeUrgency(raw)
  if (code === 'URGENT') return 0
  if (code === 'IMPORTANT') return 1
  return 2
}

/** 停留时长文案。 */
export function formatStayDuration(from?: string | null, now = Date.now()) {
  const date = parseApiDateTime(from)
  if (!date) return ''
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60000))
  const days = Math.floor(minutes / (60 * 24))
  const hours = Math.floor((minutes % (60 * 24)) / 60)
  const mins = minutes % 60
  if (days > 0) return `${days}天${hours}小时`
  if (hours > 0) return `${hours}小时${mins}分`
  return `${mins}分钟`
}

/** 起止耗时文案。 */
export function formatElapsed(
  startedAt?: string | null,
  endedAt?: string | null
) {
  const start = parseApiDateTime(startedAt)
  const end = parseApiDateTime(endedAt) ?? new Date()
  if (!start) return ''
  const elapsedMs = Math.max(0, end.getTime() - start.getTime())
  const minutes = Math.floor(elapsedMs / 60000)
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  if (hours <= 0 && minutes <= 0) {
    return `${Math.max(1, Math.floor(elapsedMs / 1000))}s`
  }
  if (hours <= 0) return `${mins}m`
  return `${hours}h ${String(mins).padStart(2, '0')}m`
}

/** 待办卡片标题：优先申请标题。 */
export function taskDisplayTitle(
  task: Pick<FlowTask, 'formTitle' | 'defTitle' | 'defKey' | 'nodeName'>
) {
  return (
    task.formTitle?.trim() ||
    task.defTitle?.trim() ||
    task.defKey?.trim() ||
    task.nodeName
  )
}

export type ProcessAttachment = {
  key: string
  name: string
  fileId?: string
  sizeLabel?: string
}

/** 从表单字段与原始 JSON 提取附件。 */
export function extractAttachments(
  formJson?: string | null,
  formFields?: FlowFormFieldView[] | null,
  schema?: ProcessFormSchema | null
): ProcessAttachment[] {
  const fromFields = (formFields ?? [])
    .filter((field) => field.type === 'file')
    .flatMap((field) =>
      parseAttachmentValue(field.rawValue || field.displayValue, field.key)
    )
  if (fromFields.length > 0) return dedupeAttachments(fromFields)

  let data: Record<string, unknown> = {}
  if (formJson?.trim()) {
    try {
      const parsed = JSON.parse(formJson) as Record<string, unknown>
      if (parsed && typeof parsed === 'object') data = parsed
    } catch {
      data = {}
    }
  }
  const fileKeys = new Set(
    (schema?.fields ?? [])
      .filter((field) => field.type === 'file')
      .map((field) => field.key)
  )
  const keys =
    fileKeys.size > 0
      ? [...fileKeys]
      : Object.keys(data).filter((key) => /file|attach|附件/i.test(key))
  return dedupeAttachments(
    keys.flatMap((key) => parseAttachmentValue(data[key], key))
  )
}

function parseAttachmentValue(
  raw: unknown,
  prefix: string
): ProcessAttachment[] {
  if (raw == null || raw === '') return []
  if (Array.isArray(raw)) {
    return raw.flatMap((item, index) =>
      parseAttachmentValue(item, `${prefix}-${index}`)
    )
  }
  if (typeof raw === 'object') {
    const row = raw as Record<string, unknown>
    const fileId = stringify(row.id ?? row.fileId)
    const name =
      stringify(
        row.originalName ?? row.fileName ?? row.name ?? row.fileUrl ?? row.url
      ) ||
      fileId ||
      prefix
    return [
      {
        key: `${prefix}-${fileId || name}`,
        name,
        fileId: looksLikeId(fileId) ? fileId : undefined,
        sizeLabel: formatSize(row.size ?? row.fileSize),
      },
    ]
  }
  const text = String(raw).trim()
  if (!text || text === '—') return []
  const parts = splitAttachmentText(text)
  return parts.map((part, index) => ({
    key: `${prefix}-${index}-${part}`,
    name: part,
    fileId: looksLikeId(part) ? part : undefined,
  }))
}

/** 附件原文拆分：文件名可能含逗号，仅在顿号或多 ID 时拆开。 */
function splitAttachmentText(text: string) {
  if (text.includes('、')) {
    return text
      .split('、')
      .map((part) => part.trim())
      .filter(Boolean)
  }
  const commaParts = text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  if (commaParts.length > 1 && commaParts.every((part) => looksLikeId(part))) {
    return commaParts
  }
  return [text]
}

function dedupeAttachments(items: ProcessAttachment[]) {
  const seen = new Set<string>()
  return items.filter((item) => {
    const token = item.fileId || item.name
    if (seen.has(token)) return false
    seen.add(token)
    return true
  })
}

function stringify(value: unknown) {
  if (value == null) return ''
  return String(value).trim()
}

function looksLikeId(value?: string) {
  return Boolean(value && /^\d{8,}$/.test(value))
}

function formatSize(value: unknown) {
  const size = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(size) || size <= 0) return undefined
  if (size < 1024) return `${size}B`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)}KB`
  return `${(size / (1024 * 1024)).toFixed(1)}MB`
}
