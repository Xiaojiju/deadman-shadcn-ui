import { cn } from '@/lib/utils'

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
      className={cn('material-symbols-outlined shrink-0', className)}
      style={{
        fontSize: size,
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
