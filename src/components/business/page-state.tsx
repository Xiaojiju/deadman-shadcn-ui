import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { BlockSkeleton } from '@/components/business/block-skeleton'

export function PageStatus({
  loading,
  error,
  empty,
  onRetry,
  children,
}: {
  loading?: boolean
  error?: unknown
  empty?: boolean
  onRetry?: () => void
  children?: ReactNode
}) {
  const { t } = useTranslation()
  if (loading) {
    return <BlockSkeleton />
  }
  if (error) {
    return (
      <div className='flex flex-col gap-3 p-6'>
        <p className='text-sm text-destructive'>{t('common.error')}</p>
        {onRetry ? (
          <Button variant='outline' size='sm' onClick={onRetry}>
            {t('common.retry')}
          </Button>
        ) : null}
      </div>
    )
  }
  if (empty) {
    return (
      <p className='p-6 text-sm text-muted-foreground'>{t('common.empty')}</p>
    )
  }
  return <>{children}</>
}

export function Forbidden() {
  const { t } = useTranslation()
  return (
    <p className='p-6 text-sm text-muted-foreground'>{t('common.forbidden')}</p>
  )
}

export function GapNotice({ textKey }: { textKey: string }) {
  const { t } = useTranslation()
  return (
    <div className='rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100'>
      {t(textKey)}
    </div>
  )
}
