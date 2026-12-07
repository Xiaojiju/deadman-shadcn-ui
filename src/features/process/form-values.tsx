import { useTranslation } from 'react-i18next'
import i18n from '@/i18n'
import { cn } from '@/lib/utils'
import type { ProcessFormSchema } from '@/features/process/form-schema'

/**
 * 将实例 formJson 解析为 label-value 行，优先使用表单编排 Schema 的字段标签。
 */
export function parseFormEntries(
  formJson: string | null | undefined,
  schema?: ProcessFormSchema | null
): { label: string; value: string; key: string }[] {
  if (!formJson?.trim()) return []
  let data: unknown
  try {
    data = JSON.parse(formJson)
  } catch {
    return [{ key: '_raw', label: i18n.t('copy.formVal.raw'), value: formJson }]
  }
  if (data == null || typeof data !== 'object' || Array.isArray(data)) {
    return [{ key: '_value', label: i18n.t('copy.formVal.value'), value: String(data) }]
  }
  const record = data as Record<string, unknown>
  const labelByKey = new Map(
    (schema?.fields ?? []).map((field) => [field.key, field.label] as const)
  )
  const optionLabelByKey = new Map(
    (schema?.fields ?? []).map((field) => [
      field.key,
      new Map((field.options ?? []).map((opt) => [String(opt.value), opt.label])),
    ])
  )
  const preferredKeys = (schema?.fields ?? []).map((field) => field.key)
  const restKeys = Object.keys(record).filter((key) => !preferredKeys.includes(key))
  const orderedKeys = [...preferredKeys.filter((key) => key in record), ...restKeys]
  return orderedKeys.map((key) => {
    const raw = record[key]
    const optionMap = optionLabelByKey.get(key)
    let value: string
    if (Array.isArray(raw)) {
      value = raw
        .map((item) => optionMap?.get(String(item)) ?? formatScalar(item))
        .join('、')
    } else if (raw != null && typeof raw === 'object') {
      value = JSON.stringify(raw)
    } else {
      const text = formatScalar(raw)
      value = optionMap?.get(text) ?? text
    }
    return {
      key,
      label: labelByKey.get(key) ?? humanizeKey(key),
      value: value || '—',
    }
  })
}

function formatScalar(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'boolean') {
    return value ? i18n.t('copy.formVal.yes') : i18n.t('copy.formVal.no')
  }
  return String(value)
}

/** 无 Schema 时将 snake_case / camelCase 转成可读标签。 */
function humanizeKey(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

/**
 * 审批/归档详情中的表单 label-value 展示。
 */
export function FormValuesPanel({
  formJson,
  schema,
  loading,
  title,
  className,
}: {
  formJson?: string | null
  schema?: ProcessFormSchema | null
  loading?: boolean
  title?: string
  className?: string
}) {
  const { t } = useTranslation()
  const entries = parseFormEntries(formJson, schema)
  return (
    <div className={cn('space-y-3', className)}>
      <h3 className='font-headline-sm'>{title ?? t('copy.formVal.title')}</h3>
      {loading ? (
        <p className='font-body-sm text-foreground-muted-light'>{t('copy.formVal.loading')}</p>
      ) : entries.length === 0 ? (
        <p className='font-body-sm text-foreground-muted-light'>{t('copy.formVal.empty')}</p>
      ) : (
        <dl className='grid gap-3 sm:grid-cols-2'>
          {entries.map((entry) => (
            <div
              key={entry.key}
              className='rounded-lg border border-border-light/60 bg-surface-container-low px-3 py-2.5'
            >
              <dt className='font-label-sm text-foreground-muted-light'>{entry.label}</dt>
              <dd className='mt-1 break-words font-body-md-medium text-on-surface whitespace-pre-wrap'>
                {entry.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
