import { forwardRef, type HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export const SurfaceCard = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement>
>(function SurfaceCard({ className, ...props }, ref) {
  return (
    <div
      ref={ref}
      className={cn(
        'rounded-xl bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.04)]',
        className
      )}
      {...props}
    />
  )
})
