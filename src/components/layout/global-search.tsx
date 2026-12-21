import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useAuthority } from '@/api/authority'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/business/material-icon'
import { navGroups, settingsNav, type NavItem } from '@/components/layout/nav'
import { useAuditDrawer } from '@/components/providers/audit-drawer-context'

type SearchEntry = {
  id: string
  to: string
  label: string
  group: string
  glyph: string
  keywords: string
}

const EXTRA_ITEMS: Array<NavItem & { groupKey: string }> = [
  {
    to: '/messages/compose',
    labelKey: 'nav.compose',
    glyph: 'edit_square',
    permissionRoute: '/messages/compose',
    groupKey: 'nav.messages',
  },
  {
    to: '/messages/sent',
    labelKey: 'nav.sent',
    glyph: 'outbox',
    permissionRoute: '/messages/sent',
    groupKey: 'nav.messages',
  },
  {
    to: '/messages/drafts',
    labelKey: 'nav.drafts',
    glyph: 'draft',
    permissionRoute: '/messages/drafts',
    groupKey: 'nav.messages',
  },
  {
    to: '/system/audit',
    labelKey: 'nav.audit',
    glyph: 'history',
    permissionRoute: '/system/audit',
    groupKey: 'nav.system',
  },
]

/**
 * 顶栏全局搜索：按菜单与设置项过滤，选中后跳转页面。
 */
export function GlobalSearchPalette({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { open: openAudit } = useAuditDrawer()
  const { canOpen, isPending } = useAuthority()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  const entries = useMemo(() => {
    const rows: SearchEntry[] = []
    for (const group of navGroups) {
      for (const item of group.items) {
        if (
          !isPending &&
          item.permissionRoute &&
          !canOpen(item.permissionRoute)
        )
          continue
        const label = t(item.labelKey)
        const groupLabel = t(group.labelKey)
        rows.push({
          id: item.to,
          to: item.to,
          label,
          group: groupLabel,
          glyph: item.glyph,
          keywords: `${label} ${groupLabel} ${item.to}`.toLowerCase(),
        })
      }
    }
    for (const item of EXTRA_ITEMS) {
      if (
        !isPending &&
        item.permissionRoute &&
        !canOpen(item.permissionRoute)
      )
        continue
      if (rows.some((row) => row.to === item.to)) continue
      const label = t(item.labelKey)
      const groupLabel = t(item.groupKey)
      rows.push({
        id: item.to,
        to: item.to,
        label,
        group: groupLabel,
        glyph: item.glyph,
        keywords: `${label} ${groupLabel} ${item.to}`.toLowerCase(),
      })
    }
    for (const item of settingsNav) {
      if (
        !isPending &&
        item.permissionRoute &&
        !canOpen(item.permissionRoute)
      )
        continue
      const label = t(item.labelKey)
      const groupLabel = t('nav.settings')
      rows.push({
        id: item.to,
        to: item.to,
        label,
        group: groupLabel,
        glyph: item.glyph,
        keywords: `${label} ${groupLabel} ${item.to}`.toLowerCase(),
      })
    }
    return rows
  }, [canOpen, isPending, t])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return entries
    return entries.filter((item) => item.keywords.includes(q))
  }, [entries, query])

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function go(item: SearchEntry) {
    onClose()
    if (item.to === '/system/audit') {
      openAudit()
      return
    }
    void navigate({ to: item.to as '/' })
  }

  return (
    <div className='fixed inset-0 z-80 flex items-start justify-center p-4 pt-[12vh] sm:pt-[16vh]'>
      <button
        type='button'
        className='absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]'
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-label={t('header.searchTitle')}
        className='relative z-10 flex max-h-[min(70vh,520px)] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border-light bg-surface-container-lowest shadow-2xl'
      >
        <div className='flex items-center gap-2 border-b border-border-light px-3 py-2.5'>
          <MaterialIcon
            name='search'
            size={20}
            className='text-foreground-muted-light'
          />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActive((index) =>
                  filtered.length === 0 ? 0 : (index + 1) % filtered.length
                )
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActive((index) =>
                  filtered.length === 0
                    ? 0
                    : (index - 1 + filtered.length) % filtered.length
                )
              } else if (event.key === 'Enter') {
                event.preventDefault()
                const target = filtered[active]
                if (target) go(target)
              }
            }}
            placeholder={t('header.search')}
            className='h-9 min-w-0 flex-1 bg-transparent font-body-md text-on-surface outline-none placeholder:text-foreground-muted-light'
          />
          <kbd className='hidden rounded border border-border-light bg-surface-subtle-light px-1.5 py-0.5 font-code-sm text-[11px] text-foreground-muted-light sm:inline'>
            ESC
          </kbd>
        </div>

        <div className='min-h-0 flex-1 overflow-y-auto p-2'>
          {filtered.length === 0 ? (
            <p className='px-3 py-8 text-center font-body-sm text-foreground-muted-light'>
              {t('common.noResult')}
            </p>
          ) : (
            <ul className='flex flex-col gap-0.5'>
              {filtered.map((item, index) => {
                const selected = index === active
                return (
                  <li key={item.id}>
                    <button
                      type='button'
                      onMouseEnter={() => setActive(index)}
                      onClick={() => go(item)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors',
                        selected
                          ? 'bg-secondary text-on-secondary'
                          : 'hover:bg-surface-container-low'
                      )}
                    >
                      <span
                        className={cn(
                          'inline-flex size-8 shrink-0 items-center justify-center rounded-lg',
                          selected
                            ? 'bg-white/15'
                            : 'bg-surface-container-low text-secondary'
                        )}
                      >
                        <MaterialIcon name={item.glyph} size={18} />
                      </span>
                      <span className='min-w-0 flex-1'>
                        <span className='block truncate font-body-md-medium'>
                          {item.label}
                        </span>
                        <span
                          className={cn(
                            'block truncate font-label-sm',
                            selected
                              ? 'text-on-secondary/80'
                              : 'text-foreground-muted-light'
                          )}
                        >
                          {item.group}
                          <span className='px-1 opacity-60'>·</span>
                          {item.to}
                        </span>
                      </span>
                      <MaterialIcon
                        name='north_east'
                        size={16}
                        className={cn(
                          'shrink-0',
                          selected
                            ? 'opacity-90'
                            : 'text-foreground-muted-light'
                        )}
                      />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className='flex items-center justify-between gap-2 border-t border-border-light bg-surface-subtle-light/70 px-3 py-2 font-label-sm text-foreground-muted-light'>
          <span>{t('header.searchHint')}</span>
          <span className='hidden sm:inline'>{t('header.searchKeys')}</span>
        </div>
      </div>
    </div>
  )
}
