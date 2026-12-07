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
  /** 已有 SpEL，例如 `#form['amount'] > 1000` */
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
 * 用字段、运算符和值拼出 SpEL；能识别的表达式会回填，识别不了则保留原文并允许清空重配。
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
  const parsed = parseConditionExpr(source)
  const broken = Boolean(source.trim()) && !parsed
  // 只在数字还没输完、父级表达式尚未变化时暂存草稿；表达式一变就回到解析结果。
  const [pending, setPending] = useState<ParsedCondition | null>(null)
  const [tracked, setTracked] = useState(source)
  if (tracked !== source) {
    setTracked(source)
    setPending(null)
  }
  const draft = (tracked === source ? pending : null) ?? parsed ?? EMPTY_DRAFT

  const field = fields.find((item) => item.key === draft.key)
  const built = buildConditionExpr({
    key: draft.key,
    operator: draft.operator,
    value: draft.value,
    literal: draft.literal,
    fieldType: field?.type,
  })

  /** 写回草稿，并在条件完整时通知外部。 */
  function commit(next: ExprInput) {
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
    const draftNext: ParsedCondition = {
      key: next.key,
      operator: next.operator,
      value: next.value,
      literal,
    }
    if (!next.key || !next.value.trim()) {
      setPending(draftNext)
      if (source.trim()) onChange('')
      return
    }
    // 数字还没输完时只留在本地，避免把 "1." 收成字符串。
    if (numericPending) {
      setPending(draftNext)
      return
    }
    const expr = buildConditionExpr({ ...draftNext, fieldType: matched?.type })
    setPending(null)
    if (expr && expr !== source.trim()) onChange(expr)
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

  const useOptions = Boolean(field?.options?.length)
  const useBoolean = !useOptions && BOOLEAN_TYPES.has(field?.type ?? '')
  const optionValues = field?.options ?? []
  const knownOption = optionValues.some((item) => item.value === draft.value)

  return (
    <div className='flex flex-col gap-2'>
      <div className='flex flex-col gap-2 sm:flex-row sm:items-end'>
        <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
          <Label htmlFor={`${uid}-field`}>{t('copy.cond.field')}</Label>
          <Select
            value={draft.key || undefined}
            disabled={disabled || fields.length === 0}
            onValueChange={(key) =>
              commit({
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
              commit({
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
                commit({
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
                commit({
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
                commit({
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
                commit({
                  key: draft.key,
                  operator: draft.operator,
                  value: text,
                  literal: 'number',
                })
              }}
            />
          )}
        </div>
      </div>
      {built ? (
        <p className='font-code-sm break-all text-foreground-muted-light'>
          {built}
        </p>
      ) : null}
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

/** 按字段类型推断字面量；数字字段在未输完时仍保持 number，避免中途被当成字符串。 */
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
