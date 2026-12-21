import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'

/** 数据槽占位：保留外层布局，避免整页被「加载中」替换。 */
export function BlockSkeleton({
  rows = 6,
  className,
}: {
  rows?: number
  className?: string
}) {
  return (
    <div
      className={cn('flex flex-col gap-3 p-4', className)}
      role='status'
      aria-live='polite'
    >
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton
          key={index}
          className={cn(
            'h-10 w-full',
            index % 3 === 0 && 'w-4/5',
            index % 3 === 2 && 'w-11/12'
          )}
        />
      ))}
    </div>
  )
}
