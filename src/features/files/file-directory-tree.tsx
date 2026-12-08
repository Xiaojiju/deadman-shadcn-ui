import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { filesApi, type FileDirectory } from '@/api/files'
import { cn } from '@/lib/utils'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { SurfaceCard } from '@/components/business/surface-card'

const ROOT_ID = 'all'

type TreeNode = FileDirectory & { children: TreeNode[] }

function formatCount(value: number, locale: string) {
  return value.toLocaleString(locale)
}

function buildTree(list: FileDirectory[]): TreeNode[] {
  const map = new Map<string, TreeNode>()
  for (const item of list) {
    map.set(String(item.id), { ...item, children: [] })
  }
  const roots: TreeNode[] = []
  for (const node of map.values()) {
    const parentKey =
      node.parentId != null && String(node.parentId) !== ''
        ? String(node.parentId)
        : null
    if (parentKey && map.has(parentKey)) {
      map.get(parentKey)!.children.push(node)
    } else {
      roots.push(node)
    }
  }
  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort(
      (a, b) =>
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
        String(a.id).localeCompare(String(b.id))
    )
    nodes.forEach((node) => sortNodes(node.children))
  }
  sortNodes(roots)
  return roots
}

function filterTree(nodes: TreeNode[], keyword: string): TreeNode[] {
  if (!keyword) return nodes
  const lower = keyword.toLowerCase()
  const walk = (list: TreeNode[]): TreeNode[] => {
    const result: TreeNode[] = []
    for (const node of list) {
      const children = walk(node.children)
      const matched =
        node.dirName.toLowerCase().includes(lower) ||
        node.dirCode.toLowerCase().includes(lower) ||
        (node.pathLabel || '').toLowerCase().includes(lower)
      if (matched || children.length > 0) {
        result.push({ ...node, children })
      }
    }
    return result
  }
  return walk(nodes)
}

/**
 * 文件管理左侧目录树。
 * 数据来自 /api/files/directories；选中节点回传 dirCode（全部文件为 null）。
 */
export function FileDirectoryTree({
  selectedBizType,
  totalCount,
  onSelect,
  onCreateFolder,
  onEditFolder,
  onDeleteFolder,
  className,
}: {
  selectedBizType: string | null
  /** 全部文件总数（与列表分页 total 对齐）。 */
  totalCount: number
  onSelect: (bizType: string | null, directoryId?: string | null) => void
  onCreateFolder?: () => void
  /** 编辑自定义目录；系统默认目录不会触发。 */
  onEditFolder?: (directory: FileDirectory) => void
  /** 删除自定义目录；系统默认目录不会触发。 */
  onDeleteFolder?: (directory: FileDirectory) => void
  className?: string
}) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'en' ? 'en' : 'zh-CN'
  const [query, setQuery] = useState('')
  const [rootOpen, setRootOpen] = useState(true)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const directoriesQuery = useQuery({
    queryKey: ['files', 'directories'],
    queryFn: () => filesApi.directories(),
    staleTime: 30_000,
  })

  const tree = useMemo(() => {
    const list = directoriesQuery.data ?? []
    return filterTree(buildTree(list), query.trim())
  }, [directoriesQuery.data, query])

  const selectedId = selectedBizType ?? ROOT_ID

  function collapseAll() {
    setRootOpen(false)
    setExpanded({})
  }

  function toggleNode(id: string) {
    setExpanded((current) => ({ ...current, [id]: !current[id] }))
  }

  function renderNodes(nodes: TreeNode[], depth: number) {
    return nodes.map((node) => {
      const id = String(node.id)
      const hasChildren = node.children.length > 0
      const open = expanded[id] ?? depth < 1
      const active = selectedId === node.dirCode
      return (
        <div key={id} className='flex flex-col gap-0.5'>
          <TreeButton
            label={node.dirName}
            count={formatCount(Number(node.fileCount) || 0, locale)}
            active={active}
            open={open}
            expandable={hasChildren}
            folderOpen={active || open}
            systemBuiltin={node.systemBuiltin}
            onToggle={() => toggleNode(id)}
            onSelect={() => onSelect(node.dirCode, id)}
            editTitle={t('files.editFolder')}
            onEdit={
              !node.systemBuiltin && onEditFolder
                ? () => onEditFolder(node)
                : undefined
            }
            deleteTitle={t('files.deleteFolderTitle')}
            onDelete={
              !node.systemBuiltin && onDeleteFolder
                ? () => onDeleteFolder(node)
                : undefined
            }
          />
          {hasChildren && open ? (
            <div className='flex flex-col gap-0.5 pl-4'>
              {renderNodes(node.children, depth + 1)}
            </div>
          ) : null}
        </div>
      )
    })
  }

  return (
    <SurfaceCard
      className={cn(
        'flex w-full shrink-0 flex-col overflow-hidden border border-border xl:w-64',
        className
      )}
    >
      <div className='flex items-center justify-between border-b border-border p-space-md'>
        <div className='flex items-center gap-space-xs'>
          <MaterialIcon
            name='account_tree'
            size={18}
            className='text-primary'
          />
          <h2 className='font-headline-sm text-body-md font-semibold text-foreground'>
            {t('files.treeTitle')}
          </h2>
        </div>
        <div className='flex items-center gap-1'>
          {onCreateFolder ? (
            <button
              type='button'
              title={t('files.newFolder')}
              onClick={() => onCreateFolder()}
              className='rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
            >
              <MaterialIcon name='create_new_folder' size={18} />
            </button>
          ) : null}
          <button
            type='button'
            title={t('files.treeCollapseAll')}
            onClick={collapseAll}
            className='rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
          >
            <MaterialIcon name='unfold_less' size={18} />
          </button>
        </div>
      </div>

      <div className='border-b border-border p-space-sm'>
        <div className='relative'>
          <MaterialIcon
            name='search'
            size={16}
            className='absolute top-2 left-2.5 text-muted-foreground'
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('files.treeSearch')}
            className='h-8 w-full rounded-lg border border-input bg-transparent pr-3 pl-8 font-body-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-brand focus:ring-2 focus:ring-brand/20'
          />
        </div>
      </div>

      <div className='flex max-h-[min(70vh,640px)] flex-col gap-1 overflow-y-auto p-space-sm font-body-sm'>
        {directoriesQuery.isPending ? (
          <div className='flex items-center justify-center gap-2 py-8 text-muted-foreground'>
            <MaterialIcon
              name='progress_activity'
              size={18}
              className='animate-spin'
            />
            <span>{t('common.loading')}</span>
          </div>
        ) : directoriesQuery.isError ? (
          <EmptyPanel
            dense
            icon='error'
            title={t('files.treeLoadFailed')}
            description={
              directoriesQuery.error instanceof Error
                ? directoriesQuery.error.message
                : t('common.error')
            }
          />
        ) : (
          <div className='flex flex-col gap-0.5'>
            <TreeButton
              label={t('files.treeAll')}
              count={formatCount(totalCount, locale)}
              active={selectedId === ROOT_ID}
              open={rootOpen}
              expandable
              folderOpen={rootOpen}
              onToggle={() => setRootOpen((value) => !value)}
              onSelect={() => onSelect(null, null)}
            />
            {rootOpen || query.trim() ? (
              <div className='flex flex-col gap-0.5 pl-4'>
                {tree.length === 0 ? (
                  <p className='px-2 py-2 font-label-sm text-muted-foreground'>
                    {t('common.noResult')}
                  </p>
                ) : (
                  renderNodes(tree, 0)
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </SurfaceCard>
  )
}

function TreeButton({
  label,
  count,
  active,
  open,
  expandable,
  folderOpen,
  systemBuiltin,
  editTitle,
  deleteTitle,
  onToggle,
  onSelect,
  onEdit,
  onDelete,
}: {
  label: string
  count: string
  active: boolean
  open: boolean
  expandable: boolean
  folderOpen: boolean
  systemBuiltin?: boolean
  editTitle?: string
  deleteTitle?: string
  onToggle?: () => void
  onSelect: () => void
  onEdit?: () => void
  onDelete?: () => void
}) {
  return (
    <div
      className={cn(
        'group flex w-full items-center justify-between rounded-lg px-2 py-1.5 transition-colors',
        active
          ? 'bg-primary/10 font-medium text-primary'
          : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
      )}
    >
      <div className='flex min-w-0 flex-1 items-center gap-1.5'>
        {expandable ? (
          <button
            type='button'
            aria-label={open ? 'collapse' : 'expand'}
            className='inline-flex shrink-0 text-muted-foreground'
            onClick={(event) => {
              event.stopPropagation()
              onToggle?.()
            }}
          >
            <MaterialIcon
              name={open ? 'expand_more' : 'chevron_right'}
              size={16}
            />
          </button>
        ) : (
          <span className='w-4 shrink-0' />
        )}
        <button
          type='button'
          onClick={onSelect}
          className='flex min-w-0 flex-1 items-center gap-1.5 text-left'
          title={systemBuiltin ? 'system' : undefined}
        >
          <MaterialIcon
            name={folderOpen ? 'folder_open' : 'folder'}
            size={16}
            className={cn(
              'shrink-0',
              active ? 'text-primary' : 'text-muted-foreground'
            )}
          />
          <span className='truncate'>{label}</span>
        </button>
      </div>
      <div className='ml-1 flex shrink-0 items-center gap-0.5'>
        {onEdit ? (
          <button
            type='button'
            title={editTitle}
            aria-label={editTitle}
            onClick={(event) => {
              event.stopPropagation()
              onEdit()
            }}
            className='rounded p-0.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground'
          >
            <MaterialIcon name='edit' size={14} />
          </button>
        ) : null}
        {onDelete ? (
          <button
            type='button'
            title={deleteTitle}
            aria-label={deleteTitle}
            onClick={(event) => {
              event.stopPropagation()
              onDelete()
            }}
            className='rounded p-0.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-500/20 hover:text-red-700 dark:hover:bg-red-500/25 dark:hover:text-red-200'
          >
            <MaterialIcon name='delete' size={14} />
          </button>
        ) : null}
        <button
          type='button'
          onClick={onSelect}
          className={cn(
            'font-code-sm text-[11px]',
            active ? 'text-primary' : 'text-muted-foreground'
          )}
        >
          {count}
        </button>
      </div>
    </div>
  )
}

export type { FileDirectory }
