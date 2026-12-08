import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Department } from '@/types/system'
import { cn } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'

/** 按父子关系构建部门 children 映射（根节点 key 为 `__root__`）。 */
function buildDeptChildrenMap(departments: Department[]) {
  const children = new Map<string, Department[]>()
  for (const item of departments) {
    const key = item.parentId ?? '__root__'
    const list = children.get(key) ?? []
    list.push(item)
    children.set(key, list)
  }
  for (const list of children.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  }
  return children
}

/** 收集某部门及其全部下级 ID（含自身）。 */
function collectDescendantIds(
  rootId: string,
  childrenMap: Map<string, Department[]>
) {
  const result: string[] = []
  const stack = [rootId]
  while (stack.length) {
    const id = stack.pop()!
    result.push(id)
    for (const child of childrenMap.get(id) ?? []) stack.push(child.id)
  }
  return result
}

/**
 * 部门树多选器：交互对齐「可视化通知构建工作台」指定部门。
 * 支持搜索、展开/收起、勾选穿透子部门、部分勾选态与已选胶囊。
 */
export function DepartmentMultiPicker({
  departments,
  selectedIds,
  pending = false,
  disabled = false,
  className,
  listClassName,
  showSelectedFooter = true,
  onChange,
}: {
  departments: Department[]
  selectedIds: string[]
  pending?: boolean
  disabled?: boolean
  className?: string
  /** 覆盖树列表区域高度样式 */
  listClassName?: string
  showSelectedFooter?: boolean
  onChange: (ids: string[]) => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())

  const childrenMap = useMemo(
    () => buildDeptChildrenMap(departments),
    [departments]
  )
  const deptById = useMemo(
    () => new Map(departments.map((item) => [item.id, item])),
    [departments]
  )

  useEffect(() => {
    if (!departments.length || expanded.size) return
    const roots = departments
      .filter((item) => !item.parentId)
      .map((item) => item.id)
    const withChildren = departments
      .filter((item) => departments.some((child) => child.parentId === item.id))
      .map((item) => item.id)
    setExpanded(new Set([...roots, ...withChildren].slice(0, 8)))
  }, [departments, expanded.size])

  const filteredDepartments = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return departments
    return departments.filter(
      (item) =>
        item.name.toLowerCase().includes(keyword) ||
        item.code.toLowerCase().includes(keyword)
    )
  }, [departments, query])

  const forceFlat = Boolean(query.trim())

  const roots = useMemo(() => {
    if (forceFlat) {
      return filteredDepartments.filter(
        (item) =>
          !item.parentId ||
          !filteredDepartments.some((row) => row.id === item.parentId)
      )
    }
    const base = (childrenMap.get('__root__') ?? []).filter(
      (item) =>
        filteredDepartments.some((row) => row.id === item.id) ||
        filteredDepartments.some((row) => {
          let cur: Department | undefined = row
          while (cur?.parentId) {
            if (cur.parentId === item.id) return true
            cur = deptById.get(cur.parentId)
          }
          return false
        })
    )
    return base.length
      ? base
      : filteredDepartments.filter((item) => !item.parentId)
  }, [childrenMap, filteredDepartments, forceFlat, deptById])

  const selectedItems = selectedIds
    .map((id) => deptById.get(id))
    .filter((item): item is Department => Boolean(item))

  const selectedSet = new Set(selectedIds)

  function toggleExpandAll() {
    if (expanded.size >= departments.length) {
      setExpanded(new Set())
      return
    }
    setExpanded(new Set(departments.map((item) => item.id)))
  }

  function toggleDepartment(id: string, checked: boolean) {
    if (disabled) return
    const ids = collectDescendantIds(id, childrenMap)
    if (checked) {
      onChange([...new Set([...selectedIds, ...ids])])
      return
    }
    const remove = new Set(ids)
    onChange(selectedIds.filter((item) => !remove.has(item)))
  }

  function renderNode(item: Department, depth: number) {
    const kids = childrenMap.get(item.id) ?? []
    const childIds = collectDescendantIds(item.id, childrenMap).filter(
      (id) => id !== item.id
    )
    const selectedChildCount = childIds.filter((id) => selectedSet.has(id)).length
    const checked = selectedSet.has(item.id)
    const partial =
      !checked && selectedChildCount > 0 && selectedChildCount < childIds.length
    const isOpen = forceFlat || expanded.has(item.id)

    return (
      <div key={item.id} className='space-y-1'>
        <div
          className={cn(
            'flex items-center justify-between rounded p-1.5 transition-colors',
            checked
              ? 'border border-secondary/20 bg-secondary-fixed/20'
              : 'hover:bg-surface-subtle-light'
          )}
          style={{ marginLeft: depth > 0 ? Math.min(depth, 3) * 12 : 0 }}
        >
          <div className='flex min-w-0 items-center gap-2'>
            <Checkbox
              checked={partial ? 'indeterminate' : checked}
              disabled={disabled}
              onCheckedChange={(value) =>
                toggleDepartment(item.id, value === true)
              }
            />
            {kids.length && !forceFlat ? (
              <button
                type='button'
                disabled={disabled}
                className='text-foreground-muted-light hover:text-on-surface disabled:opacity-50'
                onClick={() =>
                  setExpanded((current) => {
                    const next = new Set(current)
                    if (next.has(item.id)) next.delete(item.id)
                    else next.add(item.id)
                    return next
                  })
                }
              >
                <MaterialIcon
                  name={isOpen ? 'folder_open' : 'folder'}
                  size={16}
                  className={
                    checked || partial ? 'text-secondary' : 'text-outline-variant'
                  }
                />
              </button>
            ) : (
              <MaterialIcon
                name={depth > 0 ? 'subdirectory_arrow_right' : 'folder'}
                size={15}
                className={checked ? 'text-secondary' : 'text-outline-variant'}
              />
            )}
            <span
              className={cn(
                'truncate font-body-sm text-on-surface',
                checked && 'font-body-md-medium'
              )}
            >
              {item.name}
            </span>
            {kids.length ? (
              <span className='rounded bg-surface-container-high px-1.5 py-0.5 font-code-sm text-[10px] text-foreground-muted-light'>
                {t('messages.deptChildMeta', {
                  groups: kids.length,
                  people: item.members,
                })}
              </span>
            ) : null}
          </div>
          <div className='flex shrink-0 items-center gap-2'>
            <span
              className={cn(
                'font-code-sm text-[11px]',
                checked
                  ? 'font-semibold text-secondary'
                  : 'text-foreground-muted-light'
              )}
            >
              {t('messages.peopleCount', { count: item.members })}
            </span>
            {partial ? (
              <span className='rounded bg-secondary-fixed/40 px-1.5 py-0.5 font-label-sm text-[11px] text-secondary'>
                {t('messages.partialSelected')}
              </span>
            ) : null}
          </div>
        </div>
        {isOpen && !forceFlat
          ? kids.map((child) => renderNode(child, depth + 1))
          : null}
      </div>
    )
  }

  if (pending) {
    return (
      <div
        className={cn(
          'rounded-lg bg-surface-container-lowest px-3 py-4 font-body-sm text-foreground-muted-light',
          className
        )}
      >
        {t('common.loading')}
      </div>
    )
  }

  return (
    <div
      className={cn('flex flex-col gap-2.5', className)}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className='flex items-center gap-2'>
        <div className='relative flex-1'>
          <MaterialIcon
            name='search'
            size={16}
            className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
          />
          <Input
            value={query}
            disabled={disabled}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('messages.searchDeptPlaceholder')}
            className='h-8 rounded-lg border-input bg-transparent pr-14 pl-8 shadow-none focus-visible:ring-2 focus-visible:ring-brand/20'
          />
          <kbd className='pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-border-light/60 bg-surface-subtle-light px-1 py-0.5 font-code-sm text-[10px] text-foreground-muted-light'>
            Ctrl+F
          </kbd>
        </div>
        <button
          type='button'
          disabled={disabled}
          onClick={toggleExpandAll}
          className='flex h-8 items-center gap-1 rounded-lg border border-border-light bg-surface-container-lowest px-2.5 font-label-sm text-foreground-muted-light transition-colors hover:bg-surface-subtle-light hover:text-on-surface disabled:opacity-50'
        >
          <MaterialIcon name='unfold_more' size={15} />
          {t('messages.expandAll')}
        </button>
      </div>

      <div
        className={cn(
          'max-h-[min(40vh,320px)] space-y-1 overflow-y-auto rounded-lg border border-border-light/60 bg-surface-container-lowest p-2',
          listClassName
        )}
      >
        {(forceFlat ? filteredDepartments : roots).length === 0 ? (
          <EmptyPanel dense title={t('messages.emptyRecipients')} />
        ) : forceFlat ? (
          filteredDepartments.map((item) => renderNode(item, 0))
        ) : (
          roots.map((item) => renderNode(item, 0))
        )}
      </div>

      {showSelectedFooter ? (
        <div className='flex items-start gap-2 pt-1'>
          <div className='flex min-w-0 flex-1 flex-wrap items-center gap-1.5'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('messages.selectedDepts')}
            </span>
            {selectedItems.length === 0 ? (
              <span className='font-label-sm text-[11px] text-foreground-muted-light'>
                {t('common.dash')}
              </span>
            ) : (
              selectedItems.map((item) => (
                <span
                  key={item.id}
                  className='inline-flex items-center gap-1 rounded-full bg-secondary-fixed px-2 py-0.5 font-body-sm text-[12px] text-on-secondary-fixed'
                >
                  {item.name} ({t('messages.peopleCount', { count: item.members })})
                  <button
                    type='button'
                    disabled={disabled}
                    className='hover:text-status-destructive disabled:opacity-50'
                    onClick={() => toggleDepartment(item.id, false)}
                  >
                    <MaterialIcon name='close' size={13} />
                  </button>
                </span>
              ))
            )}
            {selectedItems.length ? (
              <span className='ml-1 font-code-sm text-[11px] text-status-success'>
                {t('messages.includeSubDepts')}
              </span>
            ) : null}
          </div>
          <button
            type='button'
            disabled={disabled || selectedItems.length === 0}
            onClick={() => onChange([])}
            className='ml-auto shrink-0 self-start font-label-sm text-foreground-muted-light hover:text-status-destructive disabled:opacity-50'
          >
            {t('messages.clearSelection')}
          </button>
        </div>
      ) : null}
    </div>
  )
}
