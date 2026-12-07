import { cn } from '@/lib/utils'

/**
 * Material Symbols 图标。固定宽高并 flex 居中，避免与文字并排时基线偏移。
 */
export function MaterialIcon({
  name,
  className,
  filled = false,
  size,
}: {
  name: string
  className?: string
  filled?: boolean
  size?: number
}) {
  return (
    <span
      className={cn(
        'material-symbols-outlined inline-flex shrink-0 items-center justify-center leading-none select-none',
        className
      )}
      style={{
        fontSize: size,
        width: size,
        height: size,
        fontVariationSettings: filled
          ? "'FILL' 1, 'wght' 400, 'GRAD' 0, 'opsz' 24"
          : "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24",
      }}
      aria-hidden
    >
      {name}
    </span>
  )
}
