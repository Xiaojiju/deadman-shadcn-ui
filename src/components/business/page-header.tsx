import { type ReactNode } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/business/material-icon'
import { crumbsFor } from '@/components/layout/nav'

/** 页面标题区面包屑。 */
export type PageHeaderCrumb = {
  label: string
  to?: string
}

/** 页面标题区返回入口。 */
export type PageHeaderBack = {
  to: string
  label: string
}

/**
 * 页面主内容顶部标题卡：面包屑、标题、说明与右侧操作。
 */
export function PageHeader({
  title,
  badge,
  description,
  status,
  actions,
  className,
  crumbs,
  back,
}: {
  title: string
  badge?: ReactNode
  description?: ReactNode
  status?: ReactNode
  actions?: ReactNode
  className?: string
  crumbs?: PageHeaderCrumb[]
  back?: PageHeaderBack
}) {
  const { t } = useTranslation()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const items =
    crumbs ??
    crumbsFor(pathname).map((item) => ({
      label: t(item.labelKey),
      to: item.to,
    }))

  return (
    <div
      className={cn(
        'flex flex-col justify-between gap-space-md rounded-xl border border-border-light bg-surface-container-lowest p-space-md shadow-[0_1px_8px_rgba(0,0,0,0.04)] md:flex-row md:items-center',
        className
      )}
    >
      <div className='flex min-w-0 flex-col gap-1'>
        {back || items.length > 0 ? (
          <div className='flex flex-wrap items-center gap-space-xs font-body-sm text-foreground-muted-light'>
            {back ? (
              <Link
                to={back.to}
                className='inline-flex items-center gap-1 font-body-md-medium text-secondary hover:text-on-surface'
              >
                <MaterialIcon name='arrow_back' size={16} />
                {back.label}
              </Link>
            ) : null}
            {back && items.length > 0 ? (
              <span className='text-outline-variant'>/</span>
            ) : null}
            {items.map((item, index) => (
              <span
                key={`${item.label}-${index}`}
                className='flex min-w-0 items-center gap-space-xs'
              >
                {index > 0 ? (
                  <span className='text-outline-variant'>/</span>
                ) : null}
                {item.to && index < items.length - 1 ? (
                  <Link
                    to={item.to}
                    className='truncate transition-colors hover:text-on-surface'
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span
                    className={
                      index === items.length - 1
                        ? 'truncate font-body-md-medium text-on-surface'
                        : 'truncate'
                    }
                  >
                    {item.label}
                  </span>
                )}
              </span>
            ))}
          </div>
        ) : null}
        <div className='mt-0.5 flex flex-wrap items-center gap-2'>
          <h1 className='font-headline-md font-bold text-foreground-light'>
            {title}
          </h1>
          {badge}
          {status}
        </div>
        {description ? (
          <div className='font-body-sm text-foreground-muted-light'>
            {description}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div className='flex flex-wrap items-center gap-space-sm self-start md:self-auto'>
          {actions}
        </div>
      ) : null}
    </div>
  )
}
