import { type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  className?: string
}) {
  if (!open) return null
  return (
    <div className='fixed inset-0 z-50'>
      <button
        type='button'
        className='absolute inset-0 bg-foreground/20 backdrop-blur-[2px] dark:bg-black/50'
        aria-label='Close'
        onClick={onClose}
      />
      <aside
        className={cn(
          'absolute inset-y-0 right-0 flex w-full max-w-[420px] flex-col border-l border-border bg-card shadow-lg',
          className
        )}
      >
        {(title || description) && (
          <div className='flex items-start justify-between gap-3 border-b border-border px-5 py-4'>
            <div>
              {title ? (
                <h2 className='text-base font-semibold'>{title}</h2>
              ) : null}
              {description ? (
                <p className='mt-1 text-sm text-muted-foreground'>
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type='button'
              className='inline-flex size-8 shrink-0 items-center justify-center rounded-md p-0 text-muted-foreground hover:bg-muted'
              onClick={onClose}
            >
              <X className='size-4' />
            </button>
          </div>
        )}
        <div className='flex-1 overflow-y-auto px-5 py-4'>{children}</div>
        {footer ? (
          <div className='border-t border-border px-5 py-3'>{footer}</div>
        ) : null}
      </aside>
    </div>
  )
}
