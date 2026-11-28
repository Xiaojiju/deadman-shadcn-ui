import { type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function PageHeader({
  title,
  badge,
  description,
  status,
  actions,
  className,
}: {
  title: string
  badge?: ReactNode
  description?: string
  status?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-start justify-between gap-space-sm',
        className
      )}
    >
      <div className='min-w-0 space-y-1.5'>
        <div className='flex flex-wrap items-center gap-2'>
          <h1 className='font-headline-lg text-foreground-light'>{title}</h1>
          {badge}
          {status}
        </div>
        {description ? (
          <p className='max-w-3xl font-body-sm text-foreground-muted-light'>
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className='flex flex-wrap items-center gap-2'>{actions}</div>
      ) : null}
    </div>
  )
}
