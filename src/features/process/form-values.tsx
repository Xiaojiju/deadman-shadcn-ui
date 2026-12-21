import { useTranslation } from 'react-i18next'
import type { FlowFormFieldView } from '@/api/process'
import { cn } from '@/lib/utils'
import { BlockSkeleton } from '@/components/business/block-skeleton'
import { MaterialIcon } from '@/components/business/material-icon'
import type { ProcessFormSchema } from '@/features/process/form-schema'
import {
  parseFormEntries,
  type FormValueEntry,
  type FormValueLookup,
} from '@/features/process/form-value-entries'
import type { Department, User } from '@/types/system'

/**
 * 审批/归档详情中的表单 label-value 展示。
 * 优先使用后端 formFields（按 ID 组装）；无则回退本地解析 formJson。
 */
export function FormValuesPanel({
  formJson,
  formFields,
  schema,
  loading,
  title,
  className,
  departments,
  users,
}: {
  formJson?: string | null
  formFields?: FlowFormFieldView[] | null
  schema?: ProcessFormSchema | null
  loading?: boolean
  title?: string
  className?: string
  departments?: Department[]
  users?: User[]
}) {
  const { t } = useTranslation()
  const lookup: FormValueLookup = { departments, users }
  const entries: FormValueEntry[] =
    formFields && formFields.length > 0
      ? formFields.map((field) => ({
          key: field.key,
          label: field.label,
          value: field.displayValue || t('common.dash'),
          type: (field.type as FormValueEntry['type']) || undefined,
        }))
      : parseFormEntries(formJson, schema, lookup)
  return (
    <div className={cn('space-y-3', className)}>
      <h3 className='font-headline-sm'>{title ?? t('copy.formVal.title')}</h3>
      {loading ? (
        <BlockSkeleton rows={4} className='p-0' />
      ) : entries.length === 0 ? (
        <p className='font-body-sm text-foreground-muted-light'>
          {t('copy.formVal.empty')}
        </p>
      ) : (
        <dl className='grid gap-3 sm:grid-cols-2'>
          {entries.map((entry) => (
            <div
              key={entry.key}
              className={cn(
                'rounded-lg border border-border-light/60 bg-surface-container-low px-3 py-2.5',
                entry.type === 'file' || entry.type === 'textarea'
                  ? 'sm:col-span-2'
                  : null
              )}
            >
              <dt className='font-label-sm text-foreground-muted-light'>
                {entry.label}
              </dt>
              <dd className='mt-1 font-body-md-medium wrap-break-word whitespace-pre-wrap text-on-surface'>
                {entry.type === 'file' ? (
                  <FileValueDisplay value={entry.value} />
                ) : (
                  entry.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

/** 附件字段：用图标 + 文件名列表展示。 */
function FileValueDisplay({ value }: { value: string }) {
  const { t } = useTranslation()
  if (!value || value === t('common.dash')) {
    return <>{t('common.dash')}</>
  }
  const names = value
    .split('、')
    .map((item) => item.trim())
    .filter(Boolean)
  if (names.length === 0) return <>{t('common.dash')}</>
  return (
    <ul className='flex flex-col gap-1.5'>
      {names.map((name) => (
        <li
          key={name}
          className='inline-flex max-w-full items-center gap-2 rounded-md border border-border-light/70 bg-surface-subtle-light px-2.5 py-1.5'
        >
          <MaterialIcon
            name='attach_file'
            size={16}
            className='shrink-0 text-secondary'
          />
          <span className='min-w-0 truncate font-body-sm text-on-surface'>
            {name}
          </span>
          <span className='shrink-0 font-label-sm text-foreground-muted-light'>
            {t('copy.formVal.attachment')}
          </span>
        </li>
      ))}
    </ul>
  )
}
