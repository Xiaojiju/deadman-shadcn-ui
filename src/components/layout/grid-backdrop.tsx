import { cn } from '@/lib/utils'

/**
 * 登录页同款网格背景（含可选光晕）。
 * 用于外观「网格背景」开关与登录页复用。
 */
export function GridBackdrop({
  className,
  orbs = true,
}: {
  className?: string
  /** 是否绘制左右光晕，默认开启 */
  orbs?: boolean
}) {
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden',
        className
      )}
    >
      <div className='absolute inset-0 bg-[linear-gradient(to_right,rgba(226,232,240,0.6)_1px,transparent_1px),linear-gradient(to_bottom,rgba(226,232,240,0.6)_1px,transparent_1px)] bg-size-[32px_32px] opacity-60 dark:bg-[linear-gradient(to_right,rgba(51,65,85,0.45)_1px,transparent_1px),linear-gradient(to_bottom,rgba(51,65,85,0.45)_1px,transparent_1px)] dark:opacity-40' />
      {orbs ? (
        <>
          <div className='absolute -top-32 -left-32 h-96 w-96 rounded-full bg-blue-100/60 blur-3xl dark:bg-primary/15' />
          <div className='absolute top-1/2 -right-32 h-120 w-120 rounded-full bg-indigo-50/70 blur-3xl dark:bg-primary/10' />
        </>
      ) : null}
    </div>
  )
}
