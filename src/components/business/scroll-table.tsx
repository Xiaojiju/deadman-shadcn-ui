import { type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** 宽表横向滚动容器；配合 sticky 操作列使用。 */
export function ScrollTable({
  className,
  minWidth = 1280,
  children,
}: {
  className?: string
  minWidth?: number
  children: ReactNode
}) {
  return (
    <div className={cn('overflow-x-auto rounded-xl border border-border bg-card', className)}>
      <table
        className='w-full border-separate border-spacing-0 text-left text-sm'
        style={{ minWidth }}
      >
        {children}
      </table>
    </div>
  )
}

export function StickyActionTh({
  children,
  className,
}: {
  children?: ReactNode
  className?: string
}) {
  return (
    <th
      className={cn(
        'sticky right-0 z-20 border-b border-border bg-muted/80 px-4 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground backdrop-blur',
        'shadow-[-8px_0_12px_-8px_rgba(15,23,42,0.18)]',
        className
      )}
    >
      {children}
    </th>
  )
}

export function StickyActionTd({
  children,
  className,
}: {
  children?: ReactNode
  className?: string
}) {
  return (
    <td
      className={cn(
        'sticky right-0 z-10 border-b border-border bg-card px-4 py-3 align-middle whitespace-nowrap',
        'shadow-[-8px_0_12px_-8px_rgba(15,23,42,0.12)]',
        className
      )}
    >
      {children}
    </td>
  )
}

export function TableTh({
  children,
  className,
}: {
  children?: ReactNode
  className?: string
}) {
  return (
    <th
      className={cn(
        'border-b border-border bg-muted/50 px-4 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground',
        className
      )}
    >
      {children}
    </th>
  )
}

export function TableTd({
  children,
  className,
}: {
  children?: ReactNode
  className?: string
}) {
  return (
    <td
      className={cn(
        'border-b border-border px-4 py-3 align-middle whitespace-nowrap',
        className
      )}
    >
      {children}
    </td>
  )
}
