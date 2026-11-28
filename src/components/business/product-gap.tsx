import { type ReactNode } from 'react'

export function ProductGap({ children }: { children?: ReactNode }) {
  if (!children) return null
  return (
    <div className='mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 font-body-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'>
      {children}
    </div>
  )
}
