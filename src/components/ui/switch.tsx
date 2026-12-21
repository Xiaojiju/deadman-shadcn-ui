import { cn } from '@/lib/utils'

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  id,
  tone = 'primary',
}: {
  checked: boolean
  onCheckedChange: (value: boolean) => void
  disabled?: boolean
  id?: string
  tone?: 'primary' | 'secondary'
}) {
  const accent = tone === 'secondary'
  return (
    <button
      id={id}
      type='button'
      role='switch'
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        accent ? 'h-6 w-10' : 'h-5 w-9',
        checked
          ? accent
            ? 'bg-secondary'
            : 'bg-primary'
          : accent
            ? 'bg-surface-container-high dark:bg-surface-container'
            : 'bg-border'
      )}
    >
      <span
        className={cn(
          'block rounded-full bg-white shadow-xs transition-transform',
          accent ? 'size-5' : 'size-4',
          checked ? 'translate-x-4' : 'translate-x-0'
        )}
      />
    </button>
  )
}
