import { useState } from 'react'
import { cn } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'
import { MaterialIcon } from '@/components/business/material-icon'

export type FilePolicyScopeOption = { id: string; name: string }

/**
 * L3 部门 / L4 角色多选器：已选胶囊 + 可搜索勾选列表。
 */
export function FilePolicyScopePicker({
  label,
  options,
  selectedIds,
  disabled,
  emptyHint,
  searchPlaceholder = '搜索...',
  noMatchHint = '无匹配项',
  className,
  onToggle,
  onRemove,
}: {
  label: string
  options: FilePolicyScopeOption[]
  selectedIds: string[]
  disabled?: boolean
  emptyHint: string
  searchPlaceholder?: string
  noMatchHint?: string
  className?: string
  onToggle: (id: string, checked: boolean) => void
  onRemove: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const selected = options.filter((item) => selectedIds.includes(item.id))
  const filtered = options.filter((item) => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return true
    return item.name.toLowerCase().includes(keyword)
  })

  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-lg border border-border-light/80 bg-surface-container-lowest p-2.5',
        className
      )}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className='flex items-center justify-between gap-2'>
        <span className='font-label-sm font-medium text-on-surface'>{label}</span>
        <span className='font-code-sm text-[11px] text-foreground-muted-light'>
          {selectedIds.length}
        </span>
      </div>
      {selected.length > 0 ? (
        <div className='flex flex-wrap gap-1'>
          {selected.map((item) => (
            <span
              key={item.id}
              className='inline-flex items-center gap-1 rounded bg-surface-container-low px-2 py-0.5 text-[11px] font-medium text-secondary'
            >
              {item.name}
              <button
                type='button'
                disabled={disabled}
                className='hover:text-status-destructive disabled:opacity-50'
                onClick={() => onRemove(item.id)}
              >
                <MaterialIcon name='close' size={12} />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className='font-label-sm text-[11px] text-foreground-muted-light'>
          {emptyHint}
        </p>
      )}
      <input
        value={query}
        disabled={disabled}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={searchPlaceholder}
        className='h-8 w-full rounded-md border border-input bg-transparent px-2 font-body-sm text-on-surface outline-none placeholder:text-foreground-muted-light focus:border-brand'
      />
      <div className='max-h-36 overflow-y-auto rounded-md border border-border-light/70'>
        {filtered.length === 0 ? (
          <p className='px-2 py-2 font-label-sm text-foreground-muted-light'>
            {noMatchHint}
          </p>
        ) : (
          filtered.map((item) => {
            const checked = selectedIds.includes(item.id)
            return (
              <label
                key={item.id}
                className='flex cursor-pointer items-center gap-2 border-b border-border-light/50 px-2 py-1.5 last:border-b-0 hover:bg-surface-subtle-light'
              >
                <Checkbox
                  checked={checked}
                  disabled={disabled}
                  onCheckedChange={(value) => onToggle(item.id, value === true)}
                />
                <span className='truncate font-body-sm text-on-surface'>
                  {item.name}
                </span>
              </label>
            )
          })
        )}
      </div>
    </div>
  )
}
