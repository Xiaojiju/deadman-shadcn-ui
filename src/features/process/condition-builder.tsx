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
import {
  BOOLEAN_TYPES,
  buildCompoundConditionExpr,
  CONDITION_OPERATORS,
  inferLiteralKind,
  isPartialNumber,
  NUMERIC_LITERAL,
  NUMERIC_TYPES,
  parseCompoundConditionExpr,
  type CompoundCondition,
  type ConditionField,
  type ConditionJoiner,
  type ConditionOperator,
  type ExprInput,
  type ParsedCondition,
} from '@/features/process/condition-expression'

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
