import { useTranslation } from 'react-i18next'
import type { FlowFormFieldView } from '@/api/process'
import { cn } from '@/lib/utils'
import { BlockSkeleton } from '@/components/business/block-skeleton'
import type { ProcessFormSchema } from '@/features/process/form-schema'
import {
  parseFormEntries,
  type FormValueEntry,
} from '@/features/process/form-value-entries'

/**
 * 待办/归档详情中的只读表单网格。
 */
export function ProcessReadonlyForm({
  formJson,
  formFields,
  schema,
  loading,
  hideFileFields,
}: {
  formJson?: string | null
  formFields?: FlowFormFieldView[] | null
  schema?: ProcessFormSchema | null
  loading?: boolean
  hideFileFields?: boolean
}) {
  const { t } = useTranslation()
  const entries: FormValueEntry[] = (
    formFields && formFields.length > 0
      ? formFields.map((field) => ({
          key: field.key,
          label: field.label,
          value: field.displayValue || t('common.dash'),
          type: (field.type as FormValueEntry['type']) || undefined,
        }))
      : parseFormEntries(formJson, schema)
  ).filter((entry) => {
    if (entry.key.startsWith('__')) return false
    if (entry.key === 'title') return false
    if (hideFileFields && String(entry.type || '').toLowerCase() === 'file') {
      return false
    }
    return true
  })

  if (loading) return <BlockSkeleton rows={4} className='p-0' />
  if (entries.length === 0) {
    return (
      <p className='font-body-sm text-foreground-muted-light'>
        {t('copy.formVal.empty')}
      </p>
    )
  }

  const blocks = entries.filter(
    (entry) => entry.type === 'textarea' || entry.value.length > 48
  )
  const cells = entries.filter((entry) => !blocks.includes(entry))

  return (
    <div className='grid grid-cols-1 gap-4 rounded-xl border border-border-light bg-surface-muted-light p-4 sm:grid-cols-3'>
      {cells.map((entry) => (
        <div key={entry.key}>
          <div className='mb-1 font-label-sm text-foreground-muted-light'>
            {entry.label}
          </div>
          <div
            className={cn(
              'font-body-md-medium text-foreground-light',
              entry.type === 'amount' && 'font-mono text-[18px] font-semibold'
            )}
          >
            {entry.value}
          </div>
        </div>
      ))}
      {blocks.map((entry) => (
        <div
          key={entry.key}
          className='border-t border-border-light pt-2 sm:col-span-3'
        >
          <div className='mb-1 font-label-sm text-foreground-muted-light'>
            {entry.label}
          </div>
          <p className='font-body-md leading-relaxed whitespace-pre-wrap text-foreground-light'>
            {entry.value}
          </p>
        </div>
      ))}
    </div>
  )
}
