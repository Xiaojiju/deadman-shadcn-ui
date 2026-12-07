import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Department } from '@/types/system'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'

export type DeptTreeNode = Department & { children: DeptTreeNode[] }

/** 构建部门树（按 sortOrder / 名称）。 */
export function buildDepartmentTree(items: Department[]): DeptTreeNode[] {
  const sorted = items
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  const ids = new Set(sorted.map((item) => item.id))
  const byParent = new Map<string, Department[]>()
  for (const item of sorted) {
    const key = item.parentId && ids.has(item.parentId) ? item.parentId : ''
    const list = byParent.get(key) ?? []
    list.push(item)
    byParent.set(key, list)
  }
  const walk = (parentKey: string): DeptTreeNode[] =>
    (byParent.get(parentKey) ?? []).map((item) => ({
      ...item,
      children: walk(item.id),
    }))
  return walk('')
}

/** 收集某部门及其全部下级 ID。 */
export function collectDepartmentDescendantIds(
  rootId: string,
  items: Department[]
): Set<string> {
  const children = new Map<string, string[]>()
  for (const item of items) {
    if (!item.parentId) continue
    const list = children.get(item.parentId) ?? []
    list.push(item.id)
    children.set(item.parentId, list)
  }
  const ids = new Set<string>([rootId])
  const stack = [...(children.get(rootId) ?? [])]
  while (stack.length) {
    const id = stack.pop()!
    if (ids.has(id)) continue
    ids.add(id)
    for (const child of children.get(id) ?? []) stack.push(child)
  }
  return ids
}

function filterTree(nodes: DeptTreeNode[], query: string): DeptTreeNode[] {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return nodes
  const matches = (node: DeptTreeNode) =>
    `${node.name} ${node.code}`.toLowerCase().includes(keyword)
  const walk = (list: DeptTreeNode[]): DeptTreeNode[] =>
    list.flatMap((node) => {
      if (matches(node)) return [{ ...node, children: node.children }]
      const children = walk(node.children)
      return children.length ? [{ ...node, children }] : []
    })
  return walk(nodes)
}

function deptIcon(depth: number, hasChildren: boolean) {
  if (depth === 0) return 'corporate_fare'
  if (hasChildren) return 'folder'
  return 'folder_open'
}

/**
 * 部门组织树（筛选 / 选人侧栏共用）。
 */
export function DepartmentOrgTree({
  departments,
  selectedId,
  onSelect,
  showAllOption = true,
  allLabel,
  className,
  dense = false,
}: {
  departments: Department[]
  /** 空字符串表示「全部」 */
  selectedId: string
  onSelect: (id: string) => void
  showAllOption?: boolean
  allLabel?: string
  className?: string
  dense?: boolean
}) {
  const { t } = useTranslation()
  const allText = allLabel ?? t('copy.dept.all')
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const roots = useMemo(
    () => buildDepartmentTree(departments),
    [departments]
  )
  const searching = Boolean(query.trim())
  const visible = useMemo(() => filterTree(roots, query), [roots, query])

  function toggle(id: string) {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className={cn('flex min-h-0 flex-col gap-2', className)}>
      <div className='relative shrink-0'>
        <MaterialIcon
          name='search'
          size={15}
          className='pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-foreground-muted-light'
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('copy.dept.search')}
          className={cn('pl-7', dense ? 'h-8' : 'h-9')}
        />
      </div>
      <div className='min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-0.5'>
        {showAllOption ? (
          <button
            type='button'
            onClick={() => onSelect('')}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors',
              selectedId === ''
                ? 'bg-secondary-fixed text-on-secondary-fixed shadow-xs'
                : 'hover:bg-surface-subtle-light'
            )}
          >
            <MaterialIcon name='domain' size={18} className='shrink-0' />
            <span className='truncate font-body-sm font-medium'>{allText}</span>
          </button>
        ) : null}
        {visible.length === 0 ? (
          <EmptyPanel
            dense
            title={t('copy.dept.empty')}
            description={t('copy.dept.emptyHint')}
          />
        ) : (
          <TreeNodes
            nodes={visible}
            depth={0}
            searching={searching}
            collapsed={collapsed}
            selectedId={selectedId}
            onSelect={onSelect}
            onToggle={toggle}
          />
        )}
      </div>
    </div>
  )
}

function TreeNodes({
  nodes,
  depth,
  searching,
  collapsed,
  selectedId,
  onSelect,
  onToggle,
}: {
  nodes: DeptTreeNode[]
  depth: number
  searching: boolean
  collapsed: Set<string>
  selectedId: string
  onSelect: (id: string) => void
  onToggle: (id: string) => void
}) {
  return (
    <div className={cn(depth > 0 && 'ml-2 border-l border-border-light/50 pl-2')}>
      {nodes.map((node) => {
        const hasChildren = node.children.length > 0
        const open = searching || !collapsed.has(node.id)
        const active = selectedId === node.id
        return (
          <div key={node.id}>
            <div
              role='button'
              tabIndex={0}
              onClick={() => onSelect(node.id)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return
                event.preventDefault()
                onSelect(node.id)
              }}
              className={cn(
                'group flex w-full cursor-pointer items-center gap-1 rounded-lg px-1.5 py-1.5 text-left transition-colors',
                active
                  ? 'bg-secondary-fixed text-on-secondary-fixed shadow-xs'
                  : 'hover:bg-surface-subtle-light',
                !node.enabled && 'opacity-70'
              )}
            >
              {hasChildren ? (
                <button
                  type='button'
                  className='inline-flex size-4 shrink-0 items-center justify-center'
                  onClick={(event) => {
                    event.stopPropagation()
                    onToggle(node.id)
                  }}
                >
                  <MaterialIcon
                    name={open ? 'expand_more' : 'chevron_right'}
                    size={16}
                    className={
                      active
                        ? 'text-on-secondary-fixed'
                        : 'text-foreground-muted-light'
                    }
                  />
                </button>
              ) : (
                <span className='inline-flex size-4 shrink-0' />
              )}
              <MaterialIcon
                name={deptIcon(depth, hasChildren)}
                size={16}
                className={cn(
                  'shrink-0',
                  active ? 'text-secondary' : 'text-foreground-muted-light'
                )}
              />
              <span
                className={cn(
                  'min-w-0 flex-1 truncate font-body-sm',
                  (active || hasChildren) && 'font-medium'
                )}
              >
                {node.name}
              </span>
              <span
                className={cn(
                  'shrink-0 font-code-sm text-[11px]',
                  active
                    ? 'text-on-secondary-fixed/80'
                    : 'text-foreground-muted-light'
                )}
              >
                {node.members}
              </span>
            </div>
            {hasChildren && open ? (
              <TreeNodes
                nodes={node.children}
                depth={depth + 1}
                searching={searching}
                collapsed={collapsed}
                selectedId={selectedId}
                onSelect={onSelect}
                onToggle={onToggle}
              />
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
