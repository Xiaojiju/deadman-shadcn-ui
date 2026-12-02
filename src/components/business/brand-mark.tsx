import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/business/material-icon'

export function BrandMark({
  className,
  iconClassName,
}: {
  className?: string
  iconClassName?: string
}) {
  return (
    <span
      className={cn(
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground',
        className
      )}
    >
      <MaterialIcon
        name='admin_panel_settings'
        size={18}
        className={iconClassName}
      />
    </span>
  )
}
