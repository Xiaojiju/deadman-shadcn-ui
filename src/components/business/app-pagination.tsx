import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationFirst,
  PaginationItem,
  PaginationLast,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

function pageWindow(current: number, total: number) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages = new Set<number>([1, total, current])
  for (let i = current - 1; i <= current + 1; i += 1) {
    if (i >= 1 && i <= total) pages.add(i)
  }
  return [...pages].sort((a, b) => a - b)
}

export function AppPagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  summary,
  className,
}: {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  pageSizeOptions?: number[]
  /** 自定义左侧摘要（如文件页「共 N 条 / 已选 M 项」）。 */
  summary?: ReactNode
  className?: string
}) {
  const { t } = useTranslation()
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1)
  const safePage = Math.min(Math.max(1, page), totalPages)
  const window = pageWindow(safePage, totalPages)

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-space-sm border-t border-border-light px-space-md py-3',
        className
      )}
    >
      <p className='font-body-sm text-foreground-muted-light'>
        {summary ?? (
          <>
            {t('common.total', { count: total })}
            <span className='mx-1 text-border-light'>·</span>
            {t('common.pageStatus', { page: safePage, total: totalPages })}
          </>
        )}
      </p>
      <div className='flex flex-wrap items-center gap-space-sm'>
        {onPageSizeChange ? (
          <label className='flex items-center gap-2 font-body-sm text-foreground-muted-light'>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => onPageSizeChange(Number(value))}
            >
              <SelectTrigger
                size='sm'
                className='h-auto w-[104px] rounded border-border-light px-2.5 py-1 font-body-sm shadow-none data-[size=sm]:h-auto [&_svg:not([class*="size-"])]:size-3.5'
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {t('common.pageSize', { size })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        ) : null}
        <Pagination className='mx-0 w-auto justify-end'>
          <PaginationContent>
            <PaginationItem>
              <PaginationFirst
                disabled={safePage <= 1}
                onClick={() => onPageChange(1)}
              />
            </PaginationItem>
            <PaginationItem>
              <PaginationPrevious
                disabled={safePage <= 1}
                onClick={() => onPageChange(safePage - 1)}
              />
            </PaginationItem>
            {window.map((item, index) => {
              const prev = window[index - 1]
              const showEllipsis = prev !== undefined && item - prev > 1
              return (
                <Fragment key={item}>
                  {showEllipsis ? (
                    <PaginationItem>
                      <PaginationEllipsis />
                    </PaginationItem>
                  ) : null}
                  <PaginationItem>
                    <PaginationLink
                      isActive={item === safePage}
                      onClick={() => onPageChange(item)}
                    >
                      {item}
                    </PaginationLink>
                  </PaginationItem>
                </Fragment>
              )
            })}
            <PaginationItem>
              <PaginationNext
                disabled={safePage >= totalPages}
                onClick={() => onPageChange(safePage + 1)}
              />
            </PaginationItem>
            <PaginationItem>
              <PaginationLast
                disabled={safePage >= totalPages}
                onClick={() => onPageChange(totalPages)}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    </div>
  )
}
