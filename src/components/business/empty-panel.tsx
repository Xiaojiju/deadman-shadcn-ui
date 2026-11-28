import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/business/material-icon'

/** 列表/卡片容器内的空态：始终占位，不拆掉外层盒子。 */
export function EmptyPanel({
  className,
  title,
  description,
  icon = 'inbox',
  action,
  dense,
}: {
  className?: string
  title?: string
  description?: string
  icon?: string
  action?: ReactNode
  dense?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        dense ? 'px-4 py-10' : 'px-6 py-16',
        className
      )}
    >
      <span className='mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-container-low text-on-surface-variant'>
        <MaterialIcon name={icon} size={24} />
      </span>
      <p className='font-body-md-medium text-on-surface'>
        {title ?? t('common.empty')}
      </p>
      {description ? (
        <p className='mt-1 max-w-sm font-body-sm text-foreground-muted-light'>
          {description}
        </p>
      ) : null}
      {action ? <div className='mt-4'>{action}</div> : null}
    </div>
  )
}
