import i18n from '@/i18n'
import {
  parseHostList,
  type ProcessFormFieldType,
  type ProcessFormSchema,
} from '@/features/process/form-schema'
import type { Department, User } from '@/types/system'

/** 表单值展示时解析部门/人员所需的查找表。 */
export type FormValueLookup = {
  departments?: Department[]
  users?: User[]
}

/** 审批/归档详情中的单行展示项。 */
export type FormValueEntry = {
  key: string
  label: string
  value: string
  /** 字段类型，供 UI 做附件等特殊渲染 */
  type?: ProcessFormFieldType | 'meta'
}

/**
 * 将实例 formJson 解析为 label-value 行，优先使用表单编排 Schema 的字段标签，
 * 并把部门/人员 ID、紧急程度等系统元数据解析为可读文案。
 */
export function parseFormEntries(
  formJson: string | null | undefined,
  schema?: ProcessFormSchema | null,
  lookup?: FormValueLookup
): FormValueEntry[] {
  if (!formJson?.trim()) return []
  let data: unknown
  try {
    data = JSON.parse(formJson)
  } catch {
    return [{ key: '_raw', label: i18n.t('copy.formVal.raw'), value: formJson }]
  }
  if (data == null || typeof data !== 'object' || Array.isArray(data)) {
    return [
      {
        key: '_value',
        label: i18n.t('copy.formVal.value'),
        value: String(data),
      },
    ]
  }
  const record = data as Record<string, unknown>
  const fields = schema?.fields ?? []
  const fieldByKey = new Map(fields.map((field) => [field.key, field] as const))
  const labelByKey = new Map(
    fields.map((field) => [field.key, field.label] as const)
  )
  const optionLabelByKey = new Map(
    fields.map((field) => [
      field.key,
      new Map(
        (field.options ?? []).map((opt) => [String(opt.value), opt.label])
      ),
    ])
  )
  const preferredKeys = fields.map((field) => field.key)
  const restKeys = Object.keys(record).filter(
    (key) => !preferredKeys.includes(key)
  )
  const orderedKeys = [
    ...preferredKeys.filter((key) => key in record),
    ...restKeys,
  ]

  const deptNameById = buildDeptNameMap(lookup?.departments)
  const userNameById = buildUserNameMap(lookup?.users)
  const hasSystemDeptField = fields.some((field) => field.type === 'system_dept')

  const entries: FormValueEntry[] = []
  for (const key of orderedKeys) {
    const raw = record[key]
    const field = fieldByKey.get(key)

    // 内部元数据：紧急程度展示；发起部门 ID 在已有 system_dept 时隐藏，避免重复与裸 ID。
    if (key.startsWith('__')) {
      if (key === '__urgency') {
        entries.push({
          key,
          label: i18n.t('process.startUrgency'),
          value: formatUrgencyValue(raw) || i18n.t('common.dash'),
          type: 'meta',
        })
      } else if (key === '__starterDepartmentId') {
        if (hasSystemDeptField) continue
        entries.push({
          key,
          label: i18n.t('copy.formVal.starterDepartment'),
          value:
            resolveDepartmentLabel(raw, deptNameById) ||
            i18n.t('common.dash'),
          type: 'meta',
        })
      }
      continue
    }

    const optionMap = optionLabelByKey.get(key)
    const type = field?.type
    let value: string
    if (type === 'department' || type === 'system_dept') {
      value = resolveDepartmentLabel(raw, deptNameById)
    } else if (type === 'user') {
      value = resolveUserLabel(raw, userNameById)
    } else if (type === 'file') {
      value = formatFileValue(raw)
    } else if (type === 'amount') {
      value = formatAmountValue(raw)
    } else if (type === 'hosts') {
      value = parseHostList(raw).join('、')
    } else if (Array.isArray(raw)) {
      value = raw
        .map((item) => optionMap?.get(String(item)) ?? formatScalar(item))
        .join('、')
    } else if (raw != null && typeof raw === 'object') {
      value = formatObjectValue(raw, type)
    } else {
      const text = formatScalar(raw)
      value =
        optionMap?.get(text) ??
        (looksLikeUrgencyKey(key) ? formatUrgencyValue(raw) || text : text)
    }

    // 无 Schema 类型时，对像部门/用户 ID 的常见键做兜底解析。
    if (!type && value) {
      if (looksLikeDepartmentKey(key)) {
        const resolved = resolveDepartmentLabel(raw, deptNameById)
        if (resolved) value = resolved
      } else if (looksLikeUserKey(key)) {
        const resolved = resolveUserLabel(raw, userNameById)
        if (resolved) value = resolved
      }
    }

    entries.push({
      key,
      label: labelByKey.get(key) ?? humanizeKey(key),
      value: value || i18n.t('common.dash'),
      type,
    })
  }
  return entries
}

function buildDeptNameMap(departments?: Department[]) {
  const map = new Map<string, string>()
  for (const item of departments ?? []) {
    map.set(String(item.id), item.name)
    if (item.code) map.set(item.code, item.name)
  }
  return map
}

function buildUserNameMap(users?: User[]) {
  const map = new Map<string, string>()
  for (const item of users ?? []) {
    const label =
      item.name || item.username || item.code || String(item.id)
    map.set(String(item.id), label)
    if (item.code) map.set(item.code, label)
    if (item.username) map.set(item.username, label)
  }
  return map
}

function resolveDepartmentLabel(
  raw: unknown,
  deptNameById: Map<string, string>
): string {
  const ids = splitIds(raw)
  if (ids.length === 0) return formatScalar(raw)
  return ids
    .map((id) => deptNameById.get(id) ?? id)
    .join('、')
}

function resolveUserLabel(
  raw: unknown,
  userNameById: Map<string, string>
): string {
  const ids = splitIds(raw)
  if (ids.length === 0) return formatScalar(raw)
  return ids
    .map((id) => userNameById.get(id) ?? id)
    .join('、')
}

function splitIds(raw: unknown): string[] {
  if (raw == null) return []
  if (Array.isArray(raw)) {
    return raw
      .flatMap((item) => splitIds(item))
      .filter(Boolean)
  }
  if (typeof raw === 'object') {
    const record = raw as Record<string, unknown>
    const candidate =
      record.id ?? record.userId ?? record.departmentId ?? record.value
    if (candidate != null) return splitIds(candidate)
    return []
  }
  return String(raw)
    .split(/[,，\s]+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function formatUrgencyValue(raw: unknown): string {
  const text = String(raw ?? '')
    .trim()
    .toUpperCase()
  if (!text) return ''
  if (text === 'NORMAL' || text === '常规') {
    return i18n.t('process.startUrgencyNormal')
  }
  if (text === 'IMPORTANT' || text === '重要' || text === '重要关注') {
    return i18n.t('process.startUrgencyImportant')
  }
  if (text === 'URGENT' || text === '加急' || text === '紧急阻断') {
    return i18n.t('process.startUrgencyUrgent')
  }
  return String(raw)
}

function formatFileValue(raw: unknown): string {
  if (raw == null) return ''
  if (typeof raw === 'string') return raw.trim()
  if (Array.isArray(raw)) {
    return raw
      .map((item) => formatFileValue(item))
      .filter(Boolean)
      .join('、')
  }
  if (typeof raw === 'object') {
    const record = raw as Record<string, unknown>
    const name =
      record.originalName ??
      record.fileName ??
      record.name ??
      record.fileUrl ??
      record.url
    return name != null ? String(name) : JSON.stringify(raw)
  }
  return String(raw)
}

function formatAmountValue(raw: unknown): string {
  if (raw == null || raw === '') return ''
  const text = String(raw).trim()
  if (!text) return ''
  if (text.startsWith('¥') || text.startsWith('￥')) return text
  const numeric = Number(text.replace(/,/g, ''))
  if (Number.isFinite(numeric)) {
    return `¥${numeric.toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })}`
  }
  return `¥${text}`
}

function formatObjectValue(
  raw: object,
  type?: ProcessFormFieldType
): string {
  if (type === 'file') return formatFileValue(raw)
  return JSON.stringify(raw)
}

function formatScalar(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'boolean') {
    return value ? i18n.t('copy.formVal.yes') : i18n.t('copy.formVal.no')
  }
  return String(value)
}

function looksLikeUrgencyKey(key: string) {
  return /urgency|紧急/i.test(key)
}

function looksLikeDepartmentKey(key: string) {
  return /(department|dept|部门)/i.test(key)
}

function looksLikeUserKey(key: string) {
  return /(user|reimburse|applicant|报销|人员|员工)/i.test(key) &&
    !/username|userCode/i.test(key)
}

/**
 * 无 Schema 时将 snake_case / camelCase 转成可读标签；
 * 已知系统键走 i18n，避免出现英文 "Starter Department Id"。
 */
function humanizeKey(key: string): string {
  if (key === '__urgency' || key === 'urgency') {
    return i18n.t('process.startUrgency')
  }
  if (
    key === '__starterDepartmentId' ||
    key === 'starterDepartmentId' ||
    key === 'starter_department_id'
  ) {
    return i18n.t('copy.formVal.starterDepartment')
  }
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}
