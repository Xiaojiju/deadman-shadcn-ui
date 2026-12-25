import { useMemo, type ReactNode } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useAuthority } from '@/api/authority'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { settingsNav, storageKeys } from '@/components/layout/nav'

const pageMeta: Record<
  string,
  {
    scopeKey: string
    scopeHintKey: string
    storageLabelKey: string
    railLinkKey: string
  }
> = {
  '/settings/account': {
    scopeKey: 'settings.scopeTitle',
    scopeHintKey: 'settings.scopeHintAccount',
    storageLabelKey: 'settings.storageKey',
    railLinkKey: 'settings.topbarSync',
  },
  '/settings/password': {
    scopeKey: 'settings.scopeTitle',
    scopeHintKey: 'settings.scopeHintPassword',
    storageLabelKey: 'settings.credentialPolicy',
    railLinkKey: 'settings.sessionTokenLink',
  },
  '/settings/appearance': {
    scopeKey: 'settings.scopeTitleLocal',
    scopeHintKey: 'settings.scopeHintAppearance',
    storageLabelKey: 'settings.storageKey',
    railLinkKey: 'settings.topbarSync',
  },
  '/settings/notifications': {
    scopeKey: 'settings.scopeTitleLocal',
    scopeHintKey: 'settings.scopeHintNotifications',
    storageLabelKey: 'settings.storageKey',
    railLinkKey: 'settings.topbarSync',
  },
}

export function SettingsLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { canOpen } = useAuthority()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const meta = pageMeta[pathname] ?? pageMeta['/settings/account']
  const storageKey = storageKeys[pathname] ?? 'SETTINGS_V1'
  const visibleNav = useMemo(
    () =>
      settingsNav.filter(
        (item) => !item.permissionRoute || canOpen(item.permissionRoute)
      ),
    [canOpen]
  )

  return (
    <div className='mx-auto flex w-full max-w-7xl flex-col gap-space-lg'>
      <PageHeader
        crumbs={[
          { label: t('settings.hubCrumbRoot') },
          { label: t('settings.hubCrumbLeaf') },
        ]}
        title={t('settings.hubTitle')}
        description={t('settings.hubSubtitle')}
        actions={
          pathname === '/settings/password' ? (
            <span className='inline-flex items-center gap-space-xs rounded-full bg-status-success-bg-light px-2.5 py-1 font-label-sm text-status-success'>
              <MaterialIcon name='verified_user' size={14} filled />
              {t('settings.credentialHealth')}
            </span>
          ) : pathname === '/settings/appearance' ? (
            <span className='inline-flex items-center gap-space-xs rounded-full bg-status-success-bg-light px-space-sm py-1 font-label-sm text-status-success'>
              <MaterialIcon name='check_circle' size={15} filled />
              {t('settings.synced')}
            </span>
          ) : undefined
        }
      />

      <div className='flex flex-col items-start gap-space-lg lg:flex-row'>
        <aside className='flex w-full shrink-0 flex-col gap-space-md lg:w-60'>
          <div className='rounded-xl bg-surface-container-lowest p-space-sm shadow-sm'>
            <nav
              aria-label={t('nav.settings')}
              className='flex gap-1 overflow-x-auto lg:flex-col lg:gap-1'
            >
              {visibleNav.map((item) => {
                const active = pathname === item.to
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      'group flex items-center gap-space-sm rounded-lg px-3 py-2.5 whitespace-nowrap transition-colors',
                      active
                        ? 'bg-secondary-fixed font-body-md-medium text-on-secondary-fixed shadow-xs'
                        : 'font-body-md text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                    )}
                  >
                    <MaterialIcon
                      name={item.glyph}
                      size={18}
                      filled={active}
                      className={cn(
                        active
                          ? 'text-on-secondary-fixed'
                          : 'text-foreground-muted-light group-hover:text-on-surface'
                      )}
                    />
                    <span className='min-w-0 flex-1 truncate'>
                      {t(item.labelKey)}
                    </span>
                    {active ? (
                      <span className='hidden size-1.5 rounded-full bg-secondary lg:inline-block' />
                    ) : null}
                  </Link>
                )
              })}
            </nav>
          </div>

          <div className='flex flex-col gap-1.5 rounded-xl bg-surface-container-low p-space-md text-on-surface-variant'>
            <div className='flex items-center gap-1.5 font-label-md text-foreground-muted-light'>
              <MaterialIcon name='info' size={16} />
              <span>{t(meta.scopeKey)}</span>
            </div>
            <p className='font-body-sm leading-relaxed text-on-surface-variant'>
              {t(meta.scopeHintKey)}
            </p>
          </div>

          <div className='flex flex-col gap-space-sm rounded-xl bg-surface-container-lowest p-space-md shadow-sm'>
            <div className='flex items-center justify-between gap-2'>
              <span className='font-body-sm text-foreground-muted-light'>
                {t(meta.storageLabelKey)}
              </span>
              <span className='rounded bg-surface-subtle-light px-2 py-0.5 font-code-sm text-on-surface'>
                {storageKey}
              </span>
            </div>
            <div className='flex items-center justify-between gap-2'>
              <span className='font-body-sm text-foreground-muted-light'>
                {t(meta.railLinkKey)}
              </span>
              <span className='inline-flex items-center gap-1.5 font-label-sm font-medium text-status-success'>
                <span className='size-2 rounded-full bg-status-success' />
                {t('settings.ready')}
              </span>
            </div>
          </div>
        </aside>

        <section className='w-full min-w-0 flex-1'>{children}</section>
      </div>
    </div>
  )
}
