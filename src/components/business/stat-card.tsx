import { type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/business/material-icon'

export function StatCard({
  title,
  value,
  unit,
  icon,
  glyph,
  chips,
  footer,
  meta,
  className,
}: {
  title: string
  value: ReactNode
  unit?: string
  icon?: ReactNode
  glyph?: string
  chips?: ReactNode
  footer?: { to: string; label: string }
  meta?: string
  className?: string
}) {
  return (
    <article
      className={cn(
        'flex flex-col rounded-xl bg-surface-container-lowest p-space-md shadow-sm',
        className
      )}
    >
      <div className='flex items-start justify-between gap-3'>
        <h2 className='font-label-sm tracking-wider text-foreground-muted-light uppercase'>
          {title}
        </h2>
        {glyph ? (
          <span className='flex h-8 w-8 items-center justify-center rounded-lg bg-secondary-fixed text-on-secondary-fixed'>
            <MaterialIcon name={glyph} size={18} />
          </span>
        ) : icon ? (
          <span className='flex h-8 w-8 items-center justify-center rounded-lg bg-secondary-fixed text-on-secondary-fixed'>
            {icon}
          </span>
        ) : null}
      </div>
      <div className='mt-space-sm flex items-baseline gap-1.5'>
        <div className='font-headline-xl text-on-surface'>{value}</div>
        {unit ? (
          <span className='font-body-sm text-foreground-muted-light'>
            {unit}
          </span>
        ) : null}
      </div>
      {chips ? (
        <div className='mt-space-sm flex flex-wrap gap-1.5'>{chips}</div>
      ) : null}
      <div className='-mx-space-md mt-auto -mb-space-md flex items-center justify-between gap-2 rounded-b-xl bg-surface-subtle-light/40 px-space-md py-2.5'>
        {footer ? (
          <Link
            to={footer.to}
            className='inline-flex items-center gap-0.5 font-body-sm text-secondary'
          >
            {footer.label}
            <MaterialIcon name='arrow_forward' size={14} />
          </Link>
        ) : (
          <span />
        )}
        {meta ? (
          <span className='font-label-sm text-foreground-muted-light'>
            {meta}
          </span>
        ) : null}
      </div>
    </article>
  )
}
