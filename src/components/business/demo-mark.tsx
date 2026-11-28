import { cn } from '@/lib/utils'

/** Discreet local-preview chip. Not a backend status. */
export function DemoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded border border-outline-variant/80 bg-surface-container-lowest px-1.5 py-0.5 font-label-sm text-foreground-muted-light',
        className
      )}
    >
      本地演示
    </span>
  )
}
