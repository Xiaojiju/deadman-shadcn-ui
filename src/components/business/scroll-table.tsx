import { type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { BlockSkeleton } from '@/components/business/block-skeleton'

/** 宽表横向滚动容器；配合 sticky 勾选列与操作列使用。 */
export function ScrollTable({
  className,
  minWidth = 1280,
  loading = false,
  children,
}: {
  className?: string
  minWidth?: number
  /** 为 true 时保留表头，并在表格区域正中显示加载动画 */
  loading?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'relative overflow-x-auto rounded-xl border border-border bg-card',
        loading && 'min-h-60',
        className
      )}
    >
      <table
        className='w-full border-separate border-spacing-0 text-left text-sm'
        style={{ minWidth }}
        aria-busy={loading || undefined}
      >
        {children}
      </table>
      {loading ? (
        <div className='absolute inset-x-0 top-10 bottom-0 z-30 min-h-48 bg-card/80 backdrop-blur-[1px]'>
          <BlockSkeleton rows={5} />
        </div>
      ) : null}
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
        'sticky right-0 z-20 h-[var(--density-table-head-h)] border-b border-border bg-muted/80 px-4 py-[var(--density-table-py)] text-xs font-medium whitespace-nowrap text-muted-foreground backdrop-blur',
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
        'sticky right-0 z-10 border-b border-border bg-card px-4 py-[var(--density-table-py)] align-middle whitespace-nowrap',
        'shadow-[-8px_0_12px_-8px_rgba(15,23,42,0.12)]',
        className
      )}
    >
      {children}
    </td>
  )
}

/** 左侧固定勾选列表头，横向滚动时保持可见。 */
export function StickySelectTh({
  children,
  className,
}: {
  children?: ReactNode
  className?: string
}) {
  return (
    <th
      className={cn(
        'sticky left-0 z-20 h-[var(--density-table-head-h)] border-b border-border bg-muted/80 px-4 py-[var(--density-table-py)] text-xs font-medium whitespace-nowrap text-muted-foreground backdrop-blur',
        'shadow-[8px_0_12px_-8px_rgba(15,23,42,0.18)]',
        className
      )}
    >
      {children}
    </th>
  )
}

/** 左侧固定勾选列单元格，横向滚动时保持可见。 */
export function StickySelectTd({
  children,
  className,
}: {
  children?: ReactNode
  className?: string
}) {
  return (
    <td
      className={cn(
        'sticky left-0 z-10 border-b border-border bg-card px-4 py-[var(--density-table-py)] align-middle whitespace-nowrap',
        'shadow-[8px_0_12px_-8px_rgba(15,23,42,0.12)]',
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
        'h-[var(--density-table-head-h)] border-b border-border bg-muted/50 px-4 py-[var(--density-table-py)] text-xs font-medium whitespace-nowrap text-muted-foreground',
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
        'border-b border-border px-4 py-[var(--density-table-py)] align-middle whitespace-nowrap',
        className
      )}
    >
      {children}
    </td>
  )
}
