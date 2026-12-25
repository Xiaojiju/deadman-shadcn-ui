import { type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
  leading,
  header,
  headerClassName,
  bodyClassName,
  footerClassName,
  overlayClassName,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  className?: string
  leading?: ReactNode
  header?: ReactNode
  headerClassName?: string
  bodyClassName?: string
  footerClassName?: string
  overlayClassName?: string
}) {
  if (!open) return null
  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-[60] flex items-center justify-center p-4',
        overlayClassName
      )}
    >
      <button
        type='button'
        className='absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] dark:bg-black/50'
        aria-label='Close'
        onClick={onClose}
      />
      <div
        className={cn(
          'relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl',
          className
        )}
      >
        <div
          className={cn(
            'flex items-start justify-between gap-3 border-b border-border px-5 py-4',
            headerClassName
          )}
        >
          {header ?? (
            <div className={cn('min-w-0', leading && 'flex items-center gap-3')}>
              {leading}
              <div className='min-w-0'>
                <h2
                  className={
                    leading
                      ? 'font-headline-sm text-foreground-light'
                      : 'text-base font-semibold'
                  }
                >
                  {title}
                </h2>
                {description ? (
                  <p
                    className={
                      leading
                        ? 'mt-0.5 font-label-sm text-foreground-muted-light'
                        : 'mt-1 text-sm text-muted-foreground'
                    }
                  >
                    {description}
                  </p>
                ) : null}
              </div>
            </div>
          )}
          <button
            type='button'
            className={cn(
              'inline-flex size-8 shrink-0 items-center justify-center rounded-md p-0 text-muted-foreground hover:bg-muted',
              (leading || header) &&
                'rounded-lg text-foreground-muted-light hover:bg-surface-container-low hover:text-on-surface'
            )}
            onClick={onClose}
          >
            <X className={cn('size-4', (leading || header) && 'size-5')} />
          </button>
        </div>
        <div
          className={cn(
            'max-h-[72vh] overflow-y-auto px-5 py-4',
            bodyClassName
          )}
        >
          {children}
        </div>
        {footer ? (
          <div
            className={cn(
              'flex justify-end gap-2 border-t border-border px-5 py-3',
              footerClassName
            )}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  )
}
