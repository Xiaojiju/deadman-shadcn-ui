/** 枚举字段的一个选项。 */
export type ConditionFieldOption = {
  /** 下拉中展示的名称 */
  label: string
  /** 写入 SpEL 的选项值 */
  value: string
}

/**
 * 可参与网关条件的表单字段。
 *
 * @param key 字段键，对应 `#form['key']`
 * @param label 字段显示名
 * @param type 字段类型，用来决定数字、布尔或字符串字面量
 * @param options 枚举选项；有值时用下拉而不是自由输入
 */
export type ConditionField = {
  key: string
  label: string
  type?: string
  options?: ConditionFieldOption[]
}

/** 支持的比较与包含运算符，顺序与界面下拉一致。 */
export const CONDITION_OPERATORS = [
  { value: '==', label: 'copy.op.eq' },
  { value: '!=', label: 'copy.op.ne' },
  { value: '>', label: 'copy.op.gt' },
  { value: '>=', label: 'copy.op.gte' },
  { value: '<', label: 'copy.op.lt' },
  { value: '<=', label: 'copy.op.lte' },
  { value: 'contains', label: 'copy.op.contains' },
] as const

export type ConditionOperator = (typeof CONDITION_OPERATORS)[number]['value']

/** 字面量写法：数字和布尔不加引号，其余用 SpEL 单引号字符串。 */
type LiteralKind = 'string' | 'number' | 'boolean'

/**
 * 从表达式反解析出的结构。
 *
 * @param key 字段键
 * @param operator 运算符
 * @param value 去掉引号后的比较值
 * @param literal 写回时使用的字面量类型
 */
export type ParsedCondition = {
  key: string
  operator: ConditionOperator
  value: string
  literal: LiteralKind
}

export type ConditionJoiner = '&&' | '||'

/** 多条件组合：若干子句 + 相邻连接符。 */
export type CompoundCondition = {
  clauses: ParsedCondition[]
  /** 长度恒为 clauses.length - 1 */
  joiners: ConditionJoiner[]
}

export type ExprInput = {
  key: string
  operator: ConditionOperator
  value: string
  literal?: LiteralKind
  /** 字段类型；未指定 literal 时用来推断字面量 */
  fieldType?: string
}

export const NUMERIC_TYPES = new Set(['number', 'amount'])

export const BOOLEAN_TYPES = new Set(['boolean', 'bool'])

const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

export const NUMERIC_LITERAL = /^-?\d+(\.\d+)?$/

/** 还在输入中的数字，例如 "-"、"1."，先不要写回表达式。 */
const NUMERIC_PARTIAL = /^-?\d*\.?\d*$/

const BOOLEAN_LITERAL = /^(true|false)$/

/**
 * 把字段、运算符和值收成 SpEL。
 * 比较运算写成 `#form['key'] > 1000`；包含写成 `#form['key'].contains('x')`，因为 SpEL 没有中缀 contains。
 * 键不合法、值为空，或数字/布尔字面量和类型对不上时返回 null。
 */
export function buildConditionExpr(input: ExprInput): string | null {
  const key = input.key.trim()
  if (!KEY_PATTERN.test(key)) return null
  const raw = input.value.trim()
  if (!raw) return null
  const ref = `#form['${key}']`
  if (input.operator === 'contains') {
    return `${ref}.contains(${quoteSpel(raw)})`
  }
  const literal = input.literal ?? inferLiteralKind(input.fieldType, raw, false)
  if (literal === 'number') {
    if (!NUMERIC_LITERAL.test(raw)) return null
    return `${ref} ${input.operator} ${raw}`
  }
  if (literal === 'boolean') {
    if (!BOOLEAN_LITERAL.test(raw)) return null
    return `${ref} ${input.operator} ${raw}`
  }
  return `${ref} ${input.operator} ${quoteSpel(raw)}`
}

/**
 * 组合多条子条件为 SpEL（`&&` / `||`）。
 * 任一条未填完整则返回 null。
 */
export function buildCompoundConditionExpr(
  compound: CompoundCondition,
  fields: ConditionField[] = []
): string | null {
  if (!compound.clauses.length) return null
  const parts: string[] = []
  for (let i = 0; i < compound.clauses.length; i += 1) {
    const clause = compound.clauses[i]!
    const matched = fields.find((item) => item.key === clause.key)
    const expr = buildConditionExpr({
      ...clause,
      fieldType: matched?.type,
    })
    if (!expr) return null
    parts.push(expr)
  }
  if (parts.length === 1) return parts[0]!
  if (compound.joiners.length !== parts.length - 1) return null
  let out = parts[0]!
  for (let i = 0; i < compound.joiners.length; i += 1) {
    out += ` ${compound.joiners[i]} ${parts[i + 1]}`
  }
  return out
}

/**
 * 反解析单条条件。
 * 识别 `#form['key'] > 1000`、`== 'x'`、`== true`，以及 `.contains('x')` 和中缀 contains。
 * 结构对不上时返回 null，调用方应展示原文。
 */
export function parseConditionExpr(expr: string): ParsedCondition | null {
  const text = expr.trim()
  if (!text) return null
  const call = text.match(
    /^#form\['([A-Za-z_][A-Za-z0-9_]*)'\]\.contains\(\s*([\s\S]*)\s*\)$/
  )
  if (call?.[1] && call[2] != null) {
    const raw = readQuoted(call[2].trim())
    if (raw == null) return null
    return {
      key: call[1],
      operator: 'contains',
      value: raw,
      literal: 'string',
    }
  }
  const infix = text.match(
    /^#form\['([A-Za-z_][A-Za-z0-9_]*)'\]\s*(==|!=|>=|<=|>|<|contains)\s*([\s\S]+)$/
  )
  if (!infix?.[1] || !infix[2] || infix[3] == null) return null
  const operator = infix[2] as ConditionOperator
  const token = readLiteral(infix[3].trim())
  if (!token) return null
  if (operator === 'contains' && token.literal !== 'string') return null
  return {
    key: infix[1],
    operator,
    value: token.value,
    literal: operator === 'contains' ? 'string' : token.literal,
  }
}

/**
 * 解析单条或由 && / || 连接的多条件表达式。
 */
export function parseCompoundConditionExpr(
  expr: string
): CompoundCondition | null {
  const text = expr.trim()
  if (!text) return null
  const single = parseConditionExpr(text)
  if (single) {
    return { clauses: [single], joiners: [] }
  }
  const segments = splitCompoundExpr(text)
  if (!segments || segments.parts.length < 2) return null
  const clauses: ParsedCondition[] = []
  for (const part of segments.parts) {
    const parsed = parseConditionExpr(part)
    if (!parsed) return null
    clauses.push(parsed)
  }
  return { clauses, joiners: segments.joiners }
}

/**
 * 按引号外的 && / || 切分表达式。
 */
function splitCompoundExpr(
  expr: string
): { parts: string[]; joiners: ConditionJoiner[] } | null {
  const parts: string[] = []
  const joiners: ConditionJoiner[] = []
  let buffer = ''
  let inQuote = false
  let i = 0
  while (i < expr.length) {
    const char = expr[i]!
    if (char === "'" && !inQuote) {
      inQuote = true
      buffer += char
      i += 1
      continue
    }
    if (char === "'" && inQuote) {
      buffer += char
      // SpEL 转义：'' 仍在引号内
      if (expr[i + 1] === "'") {
        buffer += "'"
        i += 2
        continue
      }
      inQuote = false
      i += 1
      continue
    }
    if (!inQuote) {
      const rest = expr.slice(i)
      if (rest.startsWith('&&')) {
        const part = buffer.trim()
        if (!part) return null
        parts.push(part)
        joiners.push('&&')
        buffer = ''
        i += 2
        continue
      }
      if (rest.startsWith('||')) {
        const part = buffer.trim()
        if (!part) return null
        parts.push(part)
        joiners.push('||')
        buffer = ''
        i += 2
        continue
      }
    }
    buffer += char
    i += 1
  }
  const last = buffer.trim()
  if (!last || joiners.length === 0) return null
  parts.push(last)
  if (parts.length !== joiners.length + 1) return null
  return { parts, joiners }
}

/** 数字字段上尚未成型的输入，避免把 "1." 收成字符串。 */
export function isPartialNumber(raw: string) {
  const text = raw.trim()
  return (
    text.length > 0 && NUMERIC_PARTIAL.test(text) && !NUMERIC_LITERAL.test(text)
  )
}

export function inferLiteralKind(
  fieldType: string | undefined,
  raw: string,
  numericPending: boolean
): LiteralKind {
  if (fieldType && BOOLEAN_TYPES.has(fieldType) && BOOLEAN_LITERAL.test(raw)) {
    return 'boolean'
  }
  if (fieldType && NUMERIC_TYPES.has(fieldType)) {
    if (NUMERIC_LITERAL.test(raw) || numericPending) return 'number'
  }
  if (!fieldType) {
    if (BOOLEAN_LITERAL.test(raw)) return 'boolean'
    if (NUMERIC_LITERAL.test(raw)) return 'number'
  }
  return 'string'
}

/** SpEL 字符串用单引号，内部单引号写成两个单引号。 */
function quoteSpel(value: string) {
  return `'${value.replace(/'/g, "''")}'`
}

/** 读取完整的单引号字面量；引号未闭合或后面还有多余字符时返回 null。 */
function readQuoted(token: string): string | null {
  if (!token.startsWith("'") || token.length < 2) return null
  let out = ''
  for (let index = 1; index < token.length; index += 1) {
    const char = token[index]
    if (char !== "'") {
      out += char
      continue
    }
    if (index === token.length - 1) return out
    if (token[index + 1] === "'") {
      out += "'"
      index += 1
      continue
    }
    return null
  }
  return null
}

/**
 * 用当前表单值评估网关 SpEL（支持本仓库条件构建器生成的子集）。
 * 无法解析时返回 null，调用方应回退到默认边。
 */
export function evaluateFormCondition(
  expr: string | null | undefined,
  formValues: Record<string, unknown>
): boolean | null {
  const text = expr?.trim()
  if (!text) return null
  const compound = parseCompoundConditionExpr(text)
  if (!compound) return null
  const results = compound.clauses.map((clause) =>
    evaluateClause(clause, formValues)
  )
  if (results.some((item) => item == null)) return null
  let acc = Boolean(results[0])
  for (let i = 0; i < compound.joiners.length; i += 1) {
    const next = Boolean(results[i + 1])
    acc = compound.joiners[i] === '&&' ? acc && next : acc || next
  }
  return acc
}

function evaluateClause(
  clause: ParsedCondition,
  formValues: Record<string, unknown>
): boolean | null {
  const leftRaw = formValues[clause.key]
  const leftText = leftRaw == null ? '' : String(leftRaw)
  if (clause.operator === 'contains') {
    return leftText.includes(clause.value)
  }
  if (clause.literal === 'number') {
    const left = Number(leftRaw)
    const right = Number(clause.value)
    if (!Number.isFinite(left) || !Number.isFinite(right)) return null
    switch (clause.operator) {
      case '==':
        return left === right
      case '!=':
        return left !== right
      case '>':
        return left > right
      case '>=':
        return left >= right
      case '<':
        return left < right
      case '<=':
        return left <= right
      default:
        return null
    }
  }
  if (clause.literal === 'boolean') {
    const left =
      typeof leftRaw === 'boolean'
        ? leftRaw
        : leftText === 'true'
          ? true
          : leftText === 'false'
            ? false
            : null
    if (left == null) return null
    const right = clause.value === 'true'
    return clause.operator === '==' ? left === right : left !== right
  }
  switch (clause.operator) {
    case '==':
      return leftText === clause.value
    case '!=':
      return leftText !== clause.value
    default:
      return null
  }
}

/** 识别布尔、数字或单引号字符串；其余记为无法解析。 */
function readLiteral(
  token: string
): { value: string; literal: LiteralKind } | null {
  if (BOOLEAN_LITERAL.test(token)) return { value: token, literal: 'boolean' }
  if (NUMERIC_LITERAL.test(token)) return { value: token, literal: 'number' }
  if (token.startsWith("'")) {
    const value = readQuoted(token)
    if (value == null) return null
    return { value, literal: 'string' }
  }
  return null
}
