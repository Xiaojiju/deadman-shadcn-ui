import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

export function Breadcrumbs({
  items,
}: {
  items: { label: string; to?: string }[]
}) {
  return (
    <nav className='flex min-w-0 items-center gap-1 overflow-hidden font-body-md text-muted-foreground'>
      {items.map((item, index) => (
        <span
          key={`${item.label}-${index}`}
          className='flex min-w-0 items-center gap-1'
        >
          {index > 0 ? <ChevronRight className='h-3.5 w-3.5 shrink-0' /> : null}
          {item.to && index < items.length - 1 ? (
            <Link to={item.to} className='truncate hover:text-foreground'>
              {item.label}
            </Link>
          ) : (
            <span
              className={
                index === items.length - 1
                  ? 'truncate text-foreground'
                  : 'truncate'
              }
            >
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  )
}
