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
import { buttonVariants } from '@/components/ui/button'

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
        buttonVariants({
          variant: isActive ? 'outline' : 'ghost',
          size: 'icon',
        }),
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
      className={cn('gap-1 px-2.5 sm:w-auto sm:px-3', className)}
      {...props}
    >
      <ChevronLeft className='h-4 w-4' />
      <span className='hidden sm:inline'>{t('common.prevPage')}</span>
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
      className={cn('gap-1 px-2.5 sm:w-auto sm:px-3', className)}
      {...props}
    >
      <span className='hidden sm:inline'>{t('common.nextPage')}</span>
      <ChevronRight className='h-4 w-4' />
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
      className={cn(className)}
      {...props}
    >
      <ChevronsLeft className='h-4 w-4' />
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
      className={cn(className)}
      {...props}
    >
      <ChevronsRight className='h-4 w-4' />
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
      className={cn('flex h-9 w-9 items-center justify-center', className)}
      {...props}
    >
      <MoreHorizontal className='h-4 w-4' />
      <span className='sr-only'>{t('common.morePages')}</span>
    </span>
  )
}
