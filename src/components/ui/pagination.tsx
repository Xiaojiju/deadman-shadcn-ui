import * as React from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  MoreHorizontal,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

/**
 * 分页控件基准尺寸对齐文件管理中心设计稿：
 * px-2.5 py-1、rounded、激活态 bg-secondary。
 */
const paginationItemClass =
  'inline-flex h-auto min-w-0 cursor-pointer items-center justify-center rounded border px-2.5 py-1 font-body-sm transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/30 disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-border-light disabled:text-foreground-muted-light/50 disabled:hover:bg-transparent'

export function Pagination({
  className,
  ...props
}: React.ComponentProps<'nav'>) {
  const { t } = useTranslation()
  return (
    <nav
      role='navigation'
      aria-label={t('common.pagination')}
      className={cn('mx-auto flex w-full justify-center', className)}
      {...props}
    />
  )
}

export function PaginationContent({
  className,
  ...props
}: React.ComponentProps<'ul'>) {
  return (
    <ul
      className={cn('flex flex-row items-center gap-1', className)}
      {...props}
    />
  )
}

export function PaginationItem({
  className,
  ...props
}: React.ComponentProps<'li'>) {
  return <li className={cn('', className)} {...props} />
}

type PaginationLinkProps = {
  isActive?: boolean
} & React.ComponentProps<'button'>

export function PaginationLink({
  className,
  isActive,
  ...props
}: PaginationLinkProps) {
  return (
    <button
      type='button'
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        paginationItemClass,
        isActive
          ? 'border-transparent bg-secondary font-medium text-on-secondary hover:bg-secondary/90'
          : 'border-border-light bg-transparent text-on-surface hover:bg-surface-subtle-light',
        className
      )}
      {...props}
    />
  )
}

export function PaginationPrevious({
  className,
  ...props
}: React.ComponentProps<typeof PaginationLink>) {
  const { t } = useTranslation()
  return (
    <PaginationLink
      aria-label={t('common.prevPage')}
      className={cn('gap-1', className)}
      {...props}
    >
      <ChevronLeft className='size-3.5' />
      <span>{t('common.prevPage')}</span>
    </PaginationLink>
  )
}

export function PaginationNext({
  className,
  ...props
}: React.ComponentProps<typeof PaginationLink>) {
  const { t } = useTranslation()
  return (
    <PaginationLink
      aria-label={t('common.nextPage')}
      className={cn('gap-1', className)}
      {...props}
    >
      <span>{t('common.nextPage')}</span>
      <ChevronRight className='size-3.5' />
    </PaginationLink>
  )
}

export function PaginationFirst({
  className,
  ...props
}: React.ComponentProps<typeof PaginationLink>) {
  const { t } = useTranslation()
  return (
    <PaginationLink
      aria-label={t('common.firstPage')}
      className={cn('px-2', className)}
      {...props}
    >
      <ChevronsLeft className='size-3.5' />
    </PaginationLink>
  )
}

export function PaginationLast({
  className,
  ...props
}: React.ComponentProps<typeof PaginationLink>) {
  const { t } = useTranslation()
  return (
    <PaginationLink
      aria-label={t('common.lastPage')}
      className={cn('px-2', className)}
      {...props}
    >
      <ChevronsRight className='size-3.5' />
    </PaginationLink>
  )
}

export function PaginationEllipsis({
  className,
  ...props
}: React.ComponentProps<'span'>) {
  const { t } = useTranslation()
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex items-center justify-center px-2.5 py-1 text-foreground-muted-light',
        className
      )}
      {...props}
    >
      <MoreHorizontal className='size-3.5' />
      <span className='sr-only'>{t('common.morePages')}</span>
    </span>
  )
}
