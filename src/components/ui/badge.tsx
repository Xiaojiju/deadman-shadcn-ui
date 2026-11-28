import { type HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export function Badge({
  className,
  tone = 'default',
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  tone?: 'default' | 'success' | 'warning' | 'destructive' | 'brand'
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium',
        tone === 'default' && 'bg-muted text-foreground',
        tone === 'success' &&
          'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
        tone === 'warning' &&
          'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
        tone === 'destructive' &&
          'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
        tone === 'brand' && 'bg-brand/10 text-brand',
        className
      )}
      {...props}
    />
  )
}
