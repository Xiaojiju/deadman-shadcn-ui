/** 表单编排字段类型（与设计稿组件库对齐）。 */
export type ProcessFormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'amount'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'datetime'
  | 'daterange'
  | 'department'
  | 'user'
  | 'file'
  | 'environment'
  | 'hosts'
  | 'system_starter'
  | 'system_dept'
  | 'system_biz_no'
  | 'system_biz_trigger'

/** 系统控件编码，审批通过后用于触发对应业务事件。 */
export type ProcessSystemControl = 'STARTER' | 'DEPT' | 'BIZ_NO' | 'BIZ_TRIGGER'

export type ProcessFormOption = {
  label: string
  value: string
}

export type ProcessFormField = {
  key: string
  label: string
  type: ProcessFormFieldType
  required?: boolean
  placeholder?: string
  options?: ProcessFormOption[]
  /** full | half */
  width?: 'full' | 'half'
  /** 是否可作为流程网关条件变量 */
  conditionVar?: boolean
  /** 系统控件映射（仅 system_* 类型） */
  systemControl?: ProcessSystemControl | null
  /** 业务触发条件绑定的事件码 / 表达式 */
  triggerEvent?: string | null
}

export type ProcessFormSchema = {
  title: string
  fields: ProcessFormField[]
}

/** 目标环境控件的默认选项，与发起审批设计稿一致。 */
export const DEFAULT_ENVIRONMENT_OPTIONS: ProcessFormOption[] = [
  { label: '生产环境 (PROD)', value: 'PROD' },
  { label: '预发布环境 (STAGING)', value: 'STAGING' },
]

export const SYSTEM_FIELD_META: Record<
  ProcessSystemControl,
  { type: ProcessFormFieldType; label: string; glyph: string; hint: string }
> = {
  STARTER: {
    type: 'system_starter',
    label: '发起人/申请人',
    glyph: 'account_circle',
    hint: '自动获取当前用户',
  },
  DEPT: {
    type: 'system_dept',
    label: '发起部门',
    glyph: 'domain',
    hint: '默认带出主部门；一人多部门时可选择',
  },
  BIZ_NO: {
    type: 'system_biz_no',
    label: '业务单号',
    glyph: 'receipt_long',
    hint: '系统自动生成流水号',
  },
  BIZ_TRIGGER: {
    type: 'system_biz_trigger',
    label: '业务触发条件',
    glyph: 'bolt',
    hint: '绑定系统业务状态/金额等触发变量',
  },
}

export function emptyFormSchema(title = '未命名表单'): ProcessFormSchema {
  return { title, fields: [] }
}

export function parseFormSchema(raw?: string | null): ProcessFormSchema | null {
  if (!raw?.trim()) return null
  try {
    const data = JSON.parse(raw) as ProcessFormSchema
    if (!data || typeof data !== 'object' || !Array.isArray(data.fields)) {
      return null
    }
    return {
      title: data.title || '未命名表单',
      fields: data.fields,
    }
  } catch {
    return null
  }
}

/** 是否为系统字段类型（编排库中的系统组件）。 */
export function isSystemFieldType(type: ProcessFormField['type']) {
  return (
    type === 'system_starter' ||
    type === 'system_dept' ||
    type === 'system_biz_no' ||
    type === 'system_biz_trigger'
  )
}

/**
 * 发起时需要写入 formJson 的系统字段。
 * 发起人/发起部门会随申请提交；业务单号与触发条件由系统侧处理。
 */
export function isSystemSubmitField(type: ProcessFormField['type']) {
  return type === 'system_starter' || type === 'system_dept'
}

/** 把主机/实例值规范成去重后的字符串列表。 */
export function parseHostList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return uniqueHosts(value.map((item) => String(item)))
  }
  if (value == null) return []
  const text = String(value).trim()
  if (!text) return []
  return uniqueHosts(text.split(/[,，\s]+/))
}

function uniqueHosts(items: string[]) {
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of items) {
    const host = item.trim()
    if (!host || seen.has(host)) continue
    seen.add(host)
    result.push(host)
  }
  return result
}
