import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/business/page-header'
import { SurfaceCard } from '@/components/business/surface-card'

export function AuditPage() {
  const { t } = useTranslation()
  return (
    <div>
      <PageHeader
        title={t('audit.title')}
        badge={<Badge>{t('audit.badge')}</Badge>}
        description={t('audit.desc')}
      />
      <SurfaceCard className='p-6'>
        <p className='font-body-sm text-muted-foreground'>{t('audit.empty')}</p>
      </SurfaceCard>
    </div>
  )
}
