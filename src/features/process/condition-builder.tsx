import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MaterialIcon } from '@/components/business/material-icon'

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

/** 条件组装器入参。 */
export type ConditionBuilderProps = {
  /** 可选字段，通常来自表单里标记为条件变量的字段 */
  fields: ConditionField[]
  /** 已有 SpEL，例如 `#form['amount'] > 1000` 或用 && / || 组合 */
  value?: string
  /** 组装或清空后的表达式 */
  onChange: (expr: string) => void
  /** 只读时禁止改条件 */
  disabled?: boolean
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

type ExprInput = {
  key: string
  operator: ConditionOperator
  value: string
  literal?: LiteralKind
  /** 字段类型；未指定 literal 时用来推断字面量 */
  fieldType?: string
}

const NUMERIC_TYPES = new Set(['number', 'amount'])
const BOOLEAN_TYPES = new Set(['boolean', 'bool'])
const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/
const NUMERIC_LITERAL = /^-?\d+(\.\d+)?$/
/** 还在输入中的数字，例如 "-"、"1."，先不要写回表达式。 */
const NUMERIC_PARTIAL = /^-?\d*\.?\d*$/
const BOOLEAN_LITERAL = /^(true|false)$/

const EMPTY_DRAFT: ParsedCondition = {
  key: '',
  operator: '==',
  value: '',
  literal: 'string',
}

/**
 * 网关条件组装器。
 * 支持一条或多条子条件，用 AND / OR 拼成 SpEL；能识别的表达式会回填。
 */
export function ConditionBuilder({
  fields,
  value,
  onChange,
  disabled,
}: ConditionBuilderProps) {
  const { t } = useTranslation()
  const uid = useId()
  const source = value ?? ''
  const parsed = parseCompoundConditionExpr(source)
  const broken = Boolean(source.trim()) && !parsed
  const [pending, setPending] = useState<CompoundCondition | null>(null)
  const [tracked, setTracked] = useState(source)
  if (tracked !== source) {
    setTracked(source)
    setPending(null)
  }
  const draft =
    (tracked === source ? pending : null) ??
    parsed ?? {
      clauses: [{ ...EMPTY_DRAFT }],
      joiners: [],
    }

  /** 写回某一子句；完整时通知外部。 */
  function commitClause(index: number, next: ExprInput) {
    const matched = fields.find((item) => item.key === next.key)
    const numericPending =
      Boolean(matched && NUMERIC_TYPES.has(matched.type ?? '')) &&
      next.operator !== 'contains' &&
      isPartialNumber(next.value)
    const literal =
      next.operator === 'contains'
        ? 'string'
        : (next.literal ??
          inferLiteralKind(matched?.type, next.value.trim(), numericPending))
    const clause: ParsedCondition = {
      key: next.key,
      operator: next.operator,
      value: next.value,
      literal,
    }
    const clauses = draft.clauses.map((item, i) =>
      i === index ? clause : item
    )
    const nextDraft: CompoundCondition = { clauses, joiners: draft.joiners }
    setPending(nextDraft)

    if (numericPending) return

    const expr = buildCompoundConditionExpr(nextDraft, fields)
    if (expr == null) {
      // 追加条件尚未填完时只保留本地草稿，避免把已有完整表达式冲掉
      const onlyEmpty =
        nextDraft.clauses.length === 1 &&
        !nextDraft.clauses[0]?.key.trim() &&
        !nextDraft.clauses[0]?.value.trim()
      if (onlyEmpty && source.trim()) onChange('')
      return
    }
    if (expr !== source.trim()) onChange(expr)
  }

  function commitJoiner(index: number, joiner: ConditionJoiner) {
    const joiners = draft.joiners.map((item, i) =>
      i === index ? joiner : item
    )
    const nextDraft: CompoundCondition = { clauses: draft.clauses, joiners }
    setPending(nextDraft)
    const expr = buildCompoundConditionExpr(nextDraft, fields)
    if (expr && expr !== source.trim()) onChange(expr)
  }

  function addClause() {
    const nextDraft: CompoundCondition = {
      clauses: [...draft.clauses, { ...EMPTY_DRAFT }],
      joiners: [...draft.joiners, '&&'],
    }
    setPending(nextDraft)
    // 新子句未填完时不写回，等用户补齐
  }

  function removeClause(index: number) {
    if (draft.clauses.length <= 1) {
      setPending({ clauses: [{ ...EMPTY_DRAFT }], joiners: [] })
      if (source.trim()) onChange('')
      return
    }
    const clauses = draft.clauses.filter((_, i) => i !== index)
    const joiners = draft.joiners.filter((_, i) => {
      if (index === 0) return i !== 0
      return i !== index - 1
    })
    const nextDraft = { clauses, joiners }
    setPending(nextDraft)
    const expr = buildCompoundConditionExpr(nextDraft, fields)
    onChange(expr ?? '')
  }

  if (broken) {
    return (
      <div className='flex flex-col gap-2'>
        <p className='font-label-sm text-foreground-muted-light'>
          无法解析为结构化条件，下面保留原始表达式。
        </p>
        <pre className='overflow-x-auto rounded-md bg-surface-container-low px-2 py-1.5 font-code-sm break-all text-on-surface'>
          {value}
        </pre>
        <Button
          type='button'
          variant='outline'
          size='sm'
          className='w-fit'
          disabled={disabled}
          onClick={() => onChange('')}
        >
          清空并重新配置
        </Button>
      </div>
    )
  }

  const preview = buildCompoundConditionExpr(draft, fields)

  return (
    <div className='flex flex-col gap-3'>
      {draft.clauses.map((clause, index) => (
        <div key={`${uid}-clause-${index}`} className='space-y-2'>
          {index > 0 ? (
            <div className='flex items-center gap-2'>
              <Select
                value={draft.joiners[index - 1] ?? '&&'}
                disabled={disabled}
                onValueChange={(next) =>
                  commitJoiner(index - 1, next as ConditionJoiner)
                }
              >
                <SelectTrigger className='h-8 w-28'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='&&'>并且 AND</SelectItem>
                  <SelectItem value='||'>或者 OR</SelectItem>
                </SelectContent>
              </Select>
              <span className='font-label-sm text-foreground-muted-light'>
                连接上一条件
              </span>
            </div>
          ) : null}
          <ConditionClauseRow
            uid={`${uid}-${index}`}
            fields={fields}
            draft={clause}
            disabled={disabled}
            canRemove={draft.clauses.length > 1}
            onChange={(next) => commitClause(index, next)}
            onRemove={() => removeClause(index)}
          />
        </div>
      ))}
      <div className='flex flex-wrap items-center gap-2'>
        <Button
          type='button'
          size='sm'
          variant='outline'
          disabled={disabled}
          onClick={addClause}
        >
          <MaterialIcon name='add' size={14} />
          添加条件
        </Button>
        {preview ? (
          <p className='min-w-0 flex-1 font-code-sm break-all text-foreground-muted-light'>
            {preview}
          </p>
        ) : null}
      </div>
    </div>
  )
}

function ConditionClauseRow({
  uid,
  fields,
  draft,
  disabled,
  canRemove,
  onChange,
  onRemove,
}: {
  uid: string
  fields: ConditionField[]
  draft: ParsedCondition
  disabled?: boolean
  canRemove: boolean
  onChange: (next: ExprInput) => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const field = fields.find((item) => item.key === draft.key)
  const useOptions = Boolean(field?.options?.length)
  const useBoolean = !useOptions && BOOLEAN_TYPES.has(field?.type ?? '')
  const optionValues = field?.options ?? []
  const knownOption = optionValues.some((item) => item.value === draft.value)

  return (
    <div className='rounded-md border border-border-light/60 bg-surface-container-lowest p-2'>
      <div className='flex flex-col gap-2 sm:flex-row sm:items-end'>
        <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
          <Label htmlFor={`${uid}-field`}>{t('copy.cond.field')}</Label>
          <Select
            value={draft.key || undefined}
            disabled={disabled || fields.length === 0}
            onValueChange={(key) =>
              onChange({
                key,
                operator: draft.operator,
                value: draft.value,
              })
            }
          >
            <SelectTrigger id={`${uid}-field`} className='w-full'>
              <SelectValue
                placeholder={
                  fields.length === 0
                    ? t('copy.cond.noFields')
                    : t('copy.cond.pickField')
                }
              />
            </SelectTrigger>
            <SelectContent>
              {draft.key && !fields.some((item) => item.key === draft.key) ? (
                <SelectItem value={draft.key}>{draft.key}</SelectItem>
              ) : null}
              {fields.map((item) => (
                <SelectItem key={item.key} value={item.key}>
                  {item.label && item.label !== item.key
                    ? `${item.label}（${item.key}）`
                    : item.key}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className='flex w-full flex-col gap-1.5 sm:w-40'>
          <Label htmlFor={`${uid}-op`}>{t('copy.cond.operator')}</Label>
          <Select
            value={draft.operator}
            disabled={disabled}
            onValueChange={(operator) =>
              onChange({
                key: draft.key,
                operator: operator as ConditionOperator,
                value: draft.value,
                literal: operator === 'contains' ? 'string' : draft.literal,
              })
            }
          >
            <SelectTrigger id={`${uid}-op`} className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONDITION_OPERATORS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {t(item.label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
          <Label htmlFor={`${uid}-value`}>{t('copy.cond.value')}</Label>
          {useOptions ? (
            <Select
              value={draft.value || undefined}
              disabled={disabled}
              onValueChange={(next) =>
                onChange({
                  key: draft.key,
                  operator: draft.operator,
                  value: next,
                  literal: inferLiteralKind(field?.type, next, false),
                })
              }
            >
              <SelectTrigger id={`${uid}-value`} className='w-full'>
                <SelectValue placeholder={t('copy.cond.pickValue')} />
              </SelectTrigger>
              <SelectContent>
                {draft.value && !knownOption ? (
                  <SelectItem value={draft.value}>{draft.value}</SelectItem>
                ) : null}
                {optionValues
                  .filter((item) => item.value)
                  .map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label || item.value}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          ) : useBoolean ? (
            <Select
              value={
                draft.value === 'true' || draft.value === 'false'
                  ? draft.value
                  : undefined
              }
              disabled={disabled}
              onValueChange={(next) =>
                onChange({
                  key: draft.key,
                  operator: draft.operator,
                  value: next,
                  literal: 'boolean',
                })
              }
            >
              <SelectTrigger id={`${uid}-value`} className='w-full'>
                <SelectValue placeholder={t('copy.cond.pickBool')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='true'>{t('copy.cond.yes')}</SelectItem>
                <SelectItem value='false'>{t('copy.cond.no')}</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <Input
              id={`${uid}-value`}
              value={draft.value}
              disabled={disabled}
              inputMode={
                field && NUMERIC_TYPES.has(field.type ?? '')
                  ? 'decimal'
                  : 'text'
              }
              placeholder={
                field && NUMERIC_TYPES.has(field.type ?? '')
                  ? t('copy.cond.example')
                  : t('copy.cond.compare')
              }
              onChange={(event) =>
                onChange({
                  key: draft.key,
                  operator: draft.operator,
                  value: event.target.value,
                })
              }
              onBlur={() => {
                if (!field || !NUMERIC_TYPES.has(field.type ?? '')) return
                const text = draft.value.trim().replace(/\.$/, '')
                if (text === draft.value.trim()) return
                if (!NUMERIC_LITERAL.test(text)) return
                onChange({
                  key: draft.key,
                  operator: draft.operator,
                  value: text,
                  literal: 'number',
                })
              }}
            />
          )}
        </div>
        {canRemove ? (
          <Button
            type='button'
            size='sm'
            variant='ghost'
            className='shrink-0 text-status-destructive'
            disabled={disabled}
            onClick={onRemove}
          >
            <MaterialIcon name='delete' size={14} />
          </Button>
        ) : null}
      </div>
    </div>
  )
}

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
function isPartialNumber(raw: string) {
  const text = raw.trim()
  return (
    text.length > 0 && NUMERIC_PARTIAL.test(text) && !NUMERIC_LITERAL.test(text)
  )
}

function inferLiteralKind(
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
