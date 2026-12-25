import { type HTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { SPLIT_SIDE_WIDTH_CLASS } from '@/components/business/split-pane-style'

/** 左右分栏容器。 */
export function SplitLayout({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col items-start gap-5 lg:flex-row', className)}
      {...props}
    />
  )
}

/** 左侧栏固定宽度，内容可以是树、导航或列表。 */
export function SplitSide({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn(SPLIT_SIDE_WIDTH_CLASS, className)} {...props} />
}

/** 右侧主区域占满剩余宽度。 */
export function SplitMain({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('min-w-0 w-full flex-1', className)} {...props} />
  )
}

/** 左侧列表面板外壳，样式对齐已办归档列表。 */
export function SplitListPanel({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        SPLIT_SIDE_WIDTH_CLASS,
        'flex flex-col overflow-hidden rounded-lg border border-border-light bg-surface-light',
        className
      )}
      {...props}
    />
  )
}

/**
 * 列表面板标题栏；可在标题下附带搜索框。
 *
 * @param title 左侧标题
 * @param extra 右侧附加信息
 * @param children 标题下方区域，例如搜索
 */
export function SplitListHeader({
  title,
  extra,
  children,
  className,
}: {
  title: ReactNode
  extra?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'border-b border-border-light bg-surface-muted-light',
        className
      )}
    >
      <div className='flex items-center justify-between gap-2 px-4 py-3'>
        <div className='min-w-0 font-label-sm text-foreground-muted-light'>
          {title}
        </div>
        {extra ? (
          <div className='shrink-0 font-label-sm text-foreground-muted-light'>
            {extra}
          </div>
        ) : null}
      </div>
      {children ? <div className='px-3 pb-3'>{children}</div> : null}
    </div>
  )
}

/** 可滚动的列表主体，行与行之间用分割线。 */
export function SplitListBody({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex max-h-[720px] flex-col divide-y divide-border-light overflow-y-auto',
        className
      )}
      {...props}
    />
  )
}
