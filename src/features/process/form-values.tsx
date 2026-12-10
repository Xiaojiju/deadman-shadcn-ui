import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { ProcessFormSchema } from '@/features/process/form-schema'
import { parseFormEntries } from '@/features/process/form-value-entries'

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
        <p className='font-body-sm text-foreground-muted-light'>
          {t('copy.formVal.loading')}
        </p>
      ) : entries.length === 0 ? (
        <p className='font-body-sm text-foreground-muted-light'>
          {t('copy.formVal.empty')}
        </p>
      ) : (
        <dl className='grid gap-3 sm:grid-cols-2'>
          {entries.map((entry) => (
            <div
              key={entry.key}
              className='rounded-lg border border-border-light/60 bg-surface-container-low px-3 py-2.5'
            >
              <dt className='font-label-sm text-foreground-muted-light'>
                {entry.label}
              </dt>
              <dd className='mt-1 font-body-md-medium wrap-break-word whitespace-pre-wrap text-on-surface'>
                {entry.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
