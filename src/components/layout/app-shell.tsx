import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Link,
  Outlet,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useAuthority } from '@/api/authority'
import { readSession } from '@/api/auth'
import { profileApi } from '@/api/system'
import { cn } from '@/lib/utils'
import { useInboxAlerts } from '@/hooks/use-inbox-alerts'
import { initials } from '@/components/business/user-identity-data'
import { BrandMark } from '@/components/business/brand-mark'
import { MaterialIcon } from '@/components/business/material-icon'
import { GlobalCopilotPanel } from '@/components/copilot/global-copilot-panel'
import { AccountMenu } from '@/components/layout/account-menu'
import { AppearanceDrawer } from '@/components/layout/appearance-drawer'
import { Breadcrumbs } from '@/components/layout/breadcrumbs'
import { GlobalSearchPalette } from '@/components/layout/global-search'
import { GridBackdrop } from '@/components/layout/grid-backdrop'
import { crumbsFor, navGroups, settingsEntry } from '@/components/layout/nav'
import { AuditDrawerContext } from '@/components/providers/audit-drawer-context'
import { useAppearance } from '@/components/providers/appearance-context'
import { AdminAuditDrawer } from '@/features/system/admin-audit-drawer'

export function AppShell() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const { appearance, setMode, setLocale, prefs } = useAppearance()
  const { canOpen, isPending, isReady, error, refetch } = useAuthority()
  const session = readSession()
  const profile = useQuery({
    queryKey: [
      'profile',
      session ? `${session.expiresAt}:${session.accessToken.slice(-16)}` : 'anon',
    ],
    queryFn: profileApi.get,
    enabled: Boolean(session),
  })
  const { unread } = useInboxAlerts()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [auditOpen, setAuditOpen] = useState(false)
  const [agentOpen, setAgentOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const auditDrawer = useMemo(
    () => ({
      open: () => setAuditOpen(true),
      close: () => setAuditOpen(false),
    }),
    []
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== 'k'
      ) {
        return
      }
      event.preventDefault()
      setSearchOpen((value) => !value)
      setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const name = profile.data?.nickname || profile.data?.username || t('brand')
  const role = profile.data?.roleCodes?.[0]
  const dark =
    appearance.mode === 'dark' ||
    (appearance.mode === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches)

  const groups = useMemo(() => {
    // 加载中暂不按空权限过滤，避免切账号瞬间侧栏被滤空；失败则不展示业务菜单
    if (isPending) {
      return navGroups
    }
    if (!isReady || error) {
      return []
    }
    return navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => !item.permissionRoute || canOpen(item.permissionRoute)
        ),
      }))
      .filter((group) => group.items.length > 0)
  }, [canOpen, error, isPending, isReady])

  const crumbs = crumbsFor(pathname).map((item) => ({
    label: t(item.labelKey),
    to: item.to,
  }))

  const sidebarWidth = collapsed ? 'w-16' : 'w-64'
  const contentPad = cn(
    collapsed ? 'lg:pl-16' : 'lg:pl-64',
    agentOpen && 'lg:pr-[420px]'
  )
  const headerInset = cn(
    collapsed ? 'lg:left-16' : 'lg:left-64',
    agentOpen && 'lg:right-[420px]'
  )

  const sidebar = (
    <aside
      className={cn(
        'flex h-full flex-col bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.04)]',
        sidebarWidth
      )}
    >
      <div className='flex h-14 items-center justify-between gap-2 px-space-md'>
        <Link to='/overview' className='flex min-w-0 items-center gap-2.5'>
          <BrandMark />
          {!collapsed ? (
            <span className='truncate font-headline-sm text-on-surface'>
              {t('brand')}
            </span>
          ) : null}
        </Link>
        <button
          type='button'
          className='hidden size-8 shrink-0 items-center justify-center rounded-md p-0 text-on-surface-variant hover:bg-surface-container-low lg:inline-flex'
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}
        >
          <MaterialIcon
            name={
              collapsed
                ? 'keyboard_double_arrow_right'
                : 'keyboard_double_arrow_left'
            }
            size={20}
          />
        </button>
      </div>
      <nav
        className={cn(
          'flex-1 space-y-space-md overflow-y-auto px-space-sm py-space-sm',
          isPending && 'opacity-60'
        )}
      >
        {error && !isPending ? (
          <div className='space-y-2 rounded-lg border border-status-destructive/30 bg-status-destructive/5 px-space-sm py-space-sm'>
            {!collapsed ? (
              <p className='font-body-sm text-status-destructive'>
                {t('nav.authorityError', {
                  defaultValue: '权限加载失败，菜单暂不可用',
                })}
              </p>
            ) : null}
            <button
              type='button'
              className='inline-flex items-center gap-1 font-label-sm text-secondary hover:underline'
              onClick={() => void refetch()}
            >
              <MaterialIcon name='refresh' size={16} />
              {!collapsed ? t('common.retry', { defaultValue: '重试' }) : null}
            </button>
          </div>
        ) : null}
        {groups.map((group) => (
          <div key={group.id}>
            {!collapsed ? (
              <div className='mb-space-xs px-space-sm font-label-sm tracking-wider text-foreground-muted-light uppercase'>
                {t(group.labelKey)}
              </div>
            ) : null}
            <div className='space-y-0.5'>
              {group.items.map((item) => {
                const active =
                  pathname === item.to || pathname.startsWith(`${item.to}/`)
                const showBadge =
                  item.badge === 'inbox' && prefs.badge && unread > 0
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileNav(false)}
                    className={cn(
                      'flex items-center gap-space-sm rounded-lg border-l-4 px-space-sm py-space-xs font-body-md-medium transition-colors',
                      active
                        ? 'border-secondary bg-secondary-fixed text-on-secondary-fixed'
                        : 'border-transparent text-on-surface-variant hover:bg-surface-container-low',
                      isPending && 'pointer-events-none'
                    )}
                    title={collapsed ? t(item.labelKey) : undefined}
                  >
                    <MaterialIcon name={item.glyph} size={18} />
                    {!collapsed ? (
                      <span className='flex min-w-0 flex-1 items-center justify-between gap-2'>
                        <span className='truncate'>{t(item.labelKey)}</span>
                        {showBadge ? (
                          <span className='inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-status-destructive px-1 font-label-sm text-on-error'>
                            {unread}
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className='px-space-sm pb-space-sm'>
        <Link
          to={settingsEntry.to}
          className={cn(
            'flex items-center gap-space-sm rounded-lg px-space-sm py-space-xs font-body-md-medium',
            pathname.startsWith('/settings')
              ? 'bg-secondary-fixed text-on-secondary-fixed'
              : 'text-on-surface-variant hover:bg-surface-container-low'
          )}
        >
          <MaterialIcon name={settingsEntry.glyph} size={18} />
          {!collapsed ? t(settingsEntry.labelKey) : null}
        </Link>
        {!collapsed ? (
          <div className='mt-space-sm flex items-center justify-between px-space-sm py-space-xs'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('nav.version')}
            </span>
            <span className='rounded bg-surface-subtle-light px-1.5 py-0.5 font-code-sm text-foreground-muted-light'>
              V1.1
            </span>
          </div>
        ) : null}
      </div>
    </aside>
  )

  const iconBtn =
    'inline-flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low'

  return (
    <AuditDrawerContext.Provider value={auditDrawer}>
      <div className='relative min-h-screen bg-surface'>
      {appearance.gridBackground ? (
        <GridBackdrop className='fixed inset-0 z-1' />
      ) : null}
      <div
        className={cn(
          'fixed top-0 left-0 z-50 hidden h-full lg:block',
          sidebarWidth
        )}
      >
        {sidebar}
      </div>
      {mobileNav ? (
        <div className='fixed inset-0 z-50 lg:hidden'>
          <button
            type='button'
            className='absolute inset-0 bg-black/40'
            onClick={() => setMobileNav(false)}
          />
          <div className='absolute inset-y-0 left-0 z-10'>{sidebar}</div>
        </div>
      ) : null}
      <div
        className={cn('relative z-2 flex min-h-screen flex-col', contentPad)}
      >
        <header
          className={cn(
            'fixed top-0 right-0 left-0 z-40 flex h-14 items-center gap-space-sm border-b border-border-light/60 bg-surface-container-lowest/90 px-margin-md shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl',
            headerInset
          )}
        >
          <button
            type='button'
            className={iconBtn}
            onClick={() =>
              window.matchMedia('(min-width: 1024px)').matches
                ? setCollapsed((value) => !value)
                : setMobileNav(true)
            }
            aria-label={t('nav.expand')}
          >
            <MaterialIcon name='menu' size={20} />
          </button>
          <Breadcrumbs items={crumbs} />
          <div className='ml-auto flex items-center gap-0.5'>
            <button
              type='button'
              className={cn(iconBtn, 'md:hidden')}
              onClick={() => setSearchOpen(true)}
              aria-label={t('header.searchTitle')}
            >
              <MaterialIcon name='search' size={20} />
            </button>
            <button
              type='button'
              className='relative mr-1 hidden items-center gap-2 rounded-lg border border-border-light bg-surface-subtle-light py-1 pr-2 pl-2 font-body-sm text-foreground-muted-light md:inline-flex'
              onClick={() => setSearchOpen(true)}
            >
              <MaterialIcon name='search' size={16} />
              <span className='max-w-40 truncate lg:max-w-55'>
                {t('header.search')}
              </span>
              <kbd className='rounded border border-border-light bg-surface-container-lowest px-1 font-code-sm'>
                ⌘K
              </kbd>
            </button>
            <button
              type='button'
              className={cn(iconBtn, 'relative')}
              onClick={() => navigate({ to: '/messages/inbox' })}
              aria-label={t('header.messages')}
            >
              <MaterialIcon name='notifications' size={20} />
              {prefs.badge && unread > 0 ? (
                <span className='absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-status-destructive' />
              ) : null}
            </button>
            <button
              type='button'
              className='inline-flex items-center gap-0.5 rounded-lg px-1.5 py-1 font-body-md-medium text-on-surface-variant hover:bg-surface-container-low'
              onClick={() =>
                setLocale(appearance.locale === 'zh-CN' ? 'en' : 'zh-CN')
              }
              aria-label={t('header.language')}
            >
              <MaterialIcon name='translate' size={18} />
              <span className='font-label-sm'>
                {appearance.locale === 'zh-CN' ? '中' : 'EN'}
              </span>
            </button>
            <button
              type='button'
              className={iconBtn}
              onClick={() => setMode(dark ? 'light' : 'dark')}
              aria-label={t('header.themeLight')}
            >
              <MaterialIcon
                name={dark ? 'dark_mode' : 'light_mode'}
                size={20}
              />
            </button>
            <button
              type='button'
              className={iconBtn}
              onClick={() => setAppearanceOpen(true)}
              aria-label={t('header.appearance')}
            >
              <MaterialIcon name='palette' size={20} />
            </button>
            <span className='mx-1 hidden h-5 w-px bg-border-light sm:block' />
            <div className='relative'>
              <button
                type='button'
                className='flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-surface-container-low'
                onClick={() => setMenuOpen((value) => !value)}
              >
                <span className='flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-surface-container text-xs font-medium text-on-secondary-fixed'>
                  {profile.data?.avatarUrl ? (
                    <img
                      src={profile.data.avatarUrl}
                      alt=''
                      className='h-full w-full object-cover'
                    />
                  ) : (
                    initials(name) || 'A'
                  )}
                </span>
                <span className='hidden text-left md:block'>
                  <span className='block font-body-md-medium leading-4 text-on-surface'>
                    {name}
                  </span>
                  <span className='block font-label-sm text-foreground-muted-light'>
                    {role ?? ''}
                  </span>
                </span>
                <MaterialIcon
                  name='expand_more'
                  size={18}
                  className='hidden text-on-surface-variant md:inline'
                />
              </button>
              <AccountMenu
                open={menuOpen}
                onClose={() => setMenuOpen(false)}
                onOpenSearch={() => setSearchOpen(true)}
                onOpenAudit={() => setAuditOpen(true)}
              />
            </div>
          </div>
        </header>
        <main
          className={cn(
            'flex-1 px-margin-md pt-20 pb-margin-md',
            appearance.gridBackground ? 'bg-transparent' : 'bg-surface'
          )}
        >
          <div className='relative z-10 mx-auto flex w-full max-w-[1736px] flex-col space-y-space-lg xl:px-2'>
            <Outlet />
          </div>
        </main>
      </div>

      {!agentOpen ? (
        <button
          type='button'
          className='fixed right-6 bottom-6 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_24px_color-mix(in_oklab,var(--primary)_35%,transparent)] hover:opacity-90'
          onClick={() => setAgentOpen(true)}
          aria-label={t('header.agent')}
        >
          <MaterialIcon name='smart_toy' size={22} />
        </button>
      ) : null}
      <AppearanceDrawer
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
      />
      {auditOpen ? (
        <AdminAuditDrawer onClose={() => setAuditOpen(false)} />
      ) : null}
      {searchOpen ? (
        <GlobalSearchPalette onClose={() => setSearchOpen(false)} />
      ) : null}
      <GlobalCopilotPanel
        open={agentOpen}
        onClose={() => setAgentOpen(false)}
        pathname={pathname}
      />
    </div>
    </AuditDrawerContext.Provider>
  )
}
