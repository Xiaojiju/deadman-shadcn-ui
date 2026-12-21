import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { Department, User } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { departmentsApi, usersApi } from '@/api/system'
import { SEED_DEPARTMENTS } from '@/lib/demo-seed'
import { withSeed } from '@/lib/seeded-list'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DemoMark } from '@/components/business/demo-mark'
import { BlockSkeleton } from '@/components/business/block-skeleton'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import {
  ScrollTable,
  StickyActionTd,
  StickyActionTh,
  TableTd,
  TableTh,
} from '@/components/business/scroll-table'
import { SurfaceCard } from '@/components/business/surface-card'
import { UserIdentity } from '@/components/business/user-identity'
import {
  toUserIdentity,
  userDisplayName,
  type UserIdentityData,
} from '@/components/business/user-identity-data'

/** 用部门接口已拼接的主管摘要组装展示身份，避免再全量拉用户。 */
function departmentManagerIdentity(
  department: Department | undefined
): UserIdentityData | undefined {
  if (!department?.manager) return undefined
  return {
    name: department.manager.name,
    code: department.manager.code,
    position: department.managerJobTitle ?? undefined,
  }
}

type DeptNode = Department & { children: DeptNode[] }

function buildDeptTree(items: Department[]): DeptNode[] {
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
  const walk = (parentKey: string): DeptNode[] =>
    (byParent.get(parentKey) ?? []).map((item) => ({
      ...item,
      children: walk(item.id),
    }))
  return walk('')
}

function filterDeptTree(nodes: DeptNode[], query: string): DeptNode[] {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return nodes
  const matches = (node: DeptNode) =>
    `${node.name} ${node.code}`.toLowerCase().includes(keyword)
  const walk = (list: DeptNode[]): DeptNode[] =>
    list.flatMap((node) => {
      if (matches(node)) return [{ ...node }]
      const children = walk(node.children)
      return children.length ? [{ ...node, children }] : []
    })
  return walk(nodes)
}

function collectBranchIds(nodes: DeptNode[], ids: string[] = []) {
  for (const node of nodes) {
    if (!node.children.length) continue
    ids.push(node.id)
    collectBranchIds(node.children, ids)
  }
  return ids
}

function maxDeptLevel(nodes: DeptNode[]) {
  let max = 0
  const walk = (list: DeptNode[], level: number) => {
    for (const node of list) {
      max = Math.max(max, level)
      if (node.children.length) walk(node.children, level + 1)
    }
  }
  walk(nodes, 1)
  return max
}

function subtreeMemberCount(id: string, items: Department[]) {
  const children = new Map<string, Department[]>()
  for (const item of items) {
    if (!item.parentId) continue
    const list = children.get(item.parentId) ?? []
    list.push(item)
    children.set(item.parentId, list)
  }
  const self = items.find((item) => item.id === id)
  let total = self?.members ?? 0
  const stack = [...(children.get(id) ?? [])]
  const seen = new Set<string>([id])
  while (stack.length) {
    const node = stack.pop()!
    if (seen.has(node.id)) continue
    seen.add(node.id)
    total += node.members
    for (const child of children.get(node.id) ?? []) stack.push(child)
  }
  return total
}

function capacityState(department: Department) {
  if (!department.capacity || department.capacity <= 0) return 'none' as const
  const ratio = department.members / department.capacity
  if (ratio >= 1) return 'full' as const
  if (ratio >= 0.85) return 'tight' as const
  return 'ample' as const
}

function deptIcon(depth: number, hasChildren: boolean) {
  if (depth === 0) return 'corporate_fare'
  if (hasChildren) return 'hub'
  if (depth >= 2) return 'layers'
  return 'apartment'
}

type ChildStatus = 'all' | 'active' | 'inactive'

export function DepartmentsPage() {
  const { t, i18n } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['departments'],
    queryFn: departmentsApi.list,
  })
  const [editing, setEditing] = useState<Department | { parentId?: string }>()
  const [cascade, setCascade] = useState<{
    department: Department
    mode: 'disable' | 'delete'
  }>()
  const [selectedId, setSelectedId] = useState<string>()
  const [treeQuery, setTreeQuery] = useState('')
  const [childQuery, setChildQuery] = useState('')
  const [childStatus, setChildStatus] = useState<ChildStatus>('all')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())

  const departmentsSeeded = withSeed(query.data, SEED_DEPARTMENTS, {
    error: query.error,
    pending: query.isPending,
  })
  const flat = useMemo(
    () =>
      departmentsSeeded.items
        .slice()
        .sort(
          (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
        ),
    [departmentsSeeded.items]
  )
  const roots = useMemo(() => buildDeptTree(flat), [flat])
  const searching = Boolean(treeQuery.trim())
  const visibleRoots = useMemo(
    () => filterDeptTree(roots, treeQuery),
    [roots, treeQuery]
  )
  const branchIds = useMemo(() => collectBranchIds(roots), [roots])
  const allCollapsed =
    branchIds.length > 0 && branchIds.every((id) => collapsed.has(id))
  const selected = flat.find((item) => item.id === selectedId) ?? flat[0]
  const children = flat.filter((item) => item.parentId === selected?.id)
  const childKeyword = childQuery.trim().toLowerCase()
  const visibleChildren = children.filter((item) => {
    if (childStatus === 'active' && !item.enabled) return false
    if (childStatus === 'inactive' && item.enabled) return false
    return childKeyword
      ? `${item.name} ${item.code}`.toLowerCase().includes(childKeyword)
      : true
  })
  const selectedManager = departmentManagerIdentity(selected)
  const enabledCount = flat.filter((item) => item.enabled).length
  const maxLevel = maxDeptLevel(roots)

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['departments'] })
  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      departmentsApi.setEnabled(id, enabled),
    onSuccess: () => {
      setCascade(undefined)
      void invalidate()
    },
    onError: () => toast.error(t('common.error')),
  })
  const remove = useMutation({
    mutationFn: (id: string) => departmentsApi.remove(id),
    onSuccess: () => {
      setCascade(undefined)
      void invalidate()
    },
    onError: () => toast.error(t('common.error')),
  })

  function selectDepartment(id: string) {
    setSelectedId(id)
    setChildQuery('')
    setChildStatus('all')
  }

  async function copyDepartmentCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      // 剪贴板不可用时仍提示编码，方便手动复制。
    }
    toast.success(t('departments.copiedCode', { code }))
  }

  function toggleBranch(id: string) {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAllBranches() {
    const expand = allCollapsed
    setCollapsed(expand ? new Set() : new Set(branchIds))
    toast.success(
      expand ? t('departments.expandedToast') : t('departments.collapsedToast')
    )
  }

  if (!authPending && !canOpen('/system/departments')) return <Forbidden />

  const selectedDepth = selected ? deptDepth(selected.id, flat) + 1 : 1
  const selectedMembers = selected ? subtreeMemberCount(selected.id, flat) : 0
  const selectedCapacity = selected ? capacityState(selected) : 'none'
  const visibleFrom = visibleChildren.length === 0 ? 0 : 1

  return (
    <div className='flex w-full flex-col gap-6'>
      <section className='flex flex-col justify-between gap-4 pt-6 md:flex-row md:items-center'>
        <div className='flex min-w-0 items-baseline gap-4'>
          <h1 className='shrink-0 font-headline-lg tracking-tight text-foreground-light'>
            {t('departments.title')}
          </h1>
          <p className='hidden font-body-sm text-foreground-muted-light sm:inline'>
            {t('departments.subtitle')}
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <div className='inline-flex rounded-lg bg-surface-container-lowest p-0.5 shadow-sm'>
            <Button
              variant='ghost'
              size='sm'
              disabled={branchIds.length === 0}
              onClick={toggleAllBranches}
            >
              <MaterialIcon name='unfold_more' size={16} />
              {t('departments.toggleAll')}
            </Button>
          </div>
          <RefreshButton
            spinning={query.isFetching}
            label={t('common.refresh')}
            onClick={() => {
              void query.refetch().then((result) => {
                if (result.error) toast.error(t('common.error'))
                else toast.success(t('departments.refreshed'))
              })
            }}
          />
          <Button onClick={() => setEditing({})}>
            <MaterialIcon name='add' size={18} />
            {t('departments.createRoot')}
          </Button>
        </div>
      </section>
      {departmentsSeeded.seeded ? (
        <div className='flex flex-wrap items-center gap-2 font-body-sm text-foreground-muted-light'>
          <DemoMark />
          <span>当前组织树来自本地演示种子（接口无数据或不可用时注入）。</span>
        </div>
      ) : null}
      <PageStatus
        error={Boolean(query.error) && !departmentsSeeded.seeded}
        onRetry={() => void query.refetch()}
      >
        <div className='grid grid-cols-1 items-start gap-6 lg:grid-cols-12'>
          <SurfaceCard className='flex flex-col overflow-hidden lg:col-span-4'>
            <div className='flex flex-col gap-2 bg-surface-muted-light/60 p-4'>
              <div className='flex items-center justify-between gap-2'>
                <div className='flex min-w-0 items-center gap-1.5'>
                  <MaterialIcon
                    name='account_tree'
                    size={20}
                    className='text-secondary'
                  />
                  <h2 className='truncate font-headline-sm'>
                    {t('departments.treeTitle')}
                  </h2>
                  <Badge className='rounded-full bg-surface-container font-code-sm text-on-secondary-fixed'>
                    {t('departments.deptCount', { count: flat.length })}
                  </Badge>
                </div>
                <button
                  type='button'
                  title={t('departments.addChildTitle')}
                  disabled={!selected}
                  className='inline-flex shrink-0 items-center gap-0.5 font-label-sm text-secondary hover:text-on-secondary-fixed disabled:opacity-40'
                  onClick={() => {
                    if (!selected) return
                    setEditing({ parentId: selected.id })
                  }}
                >
                  <MaterialIcon name='add_circle' size={16} />
                  {t('departments.addChild')}
                </button>
              </div>
              <div className='relative'>
                <MaterialIcon
                  name='search'
                  size={16}
                  className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
                />
                <Input
                  value={treeQuery}
                  placeholder={t('departments.searchTree')}
                  onChange={(event) => setTreeQuery(event.target.value)}
                  className='h-8 border-input bg-transparent pr-7 pl-8 shadow-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20'
                />
                {treeQuery ? (
                  <button
                    type='button'
                    className='absolute top-1/2 right-2 -translate-y-1/2 text-foreground-muted-light hover:text-foreground'
                    aria-label={t('departments.clearSearch')}
                    onClick={() => setTreeQuery('')}
                  >
                    <MaterialIcon name='close' size={14} />
                  </button>
                ) : null}
              </div>
            </div>
            <div className='max-h-160 overflow-y-auto p-2'>
              {query.isPending && !departmentsSeeded.seeded ? (
                <BlockSkeleton rows={8} className='p-2' />
              ) : visibleRoots.length === 0 ? (
                <EmptyPanel
                  dense
                  title={t('common.empty')}
                  description={t('common.noResult')}
                />
              ) : (
                <DeptTree
                  nodes={visibleRoots}
                  depth={0}
                  searching={searching}
                  collapsed={collapsed}
                  selectedId={selected?.id}
                  onSelect={selectDepartment}
                  onToggle={toggleBranch}
                  onAdd={(id) => setEditing({ parentId: id })}
                />
              )}
            </div>
            <div className='mt-auto flex flex-wrap items-center justify-between gap-2 bg-surface-muted-light px-4 py-2 font-label-sm text-foreground-muted-light'>
              <span className='inline-flex items-center gap-1'>
                <span className='size-2 rounded-full bg-status-success' />
                {t('departments.normalCount', { count: enabledCount })}
              </span>
              <span className='inline-flex items-center gap-1'>
                <span className='size-2 rounded-full bg-status-destructive' />
                {t('departments.disabledCount', {
                  count: flat.length - enabledCount,
                })}
              </span>
              <span className='text-outline'>
                {t('departments.maxDepth', { level: maxLevel })}
              </span>
            </div>
          </SurfaceCard>
          {query.isPending && !departmentsSeeded.seeded ? (
            <SurfaceCard className='p-6 lg:col-span-8'>
              <BlockSkeleton rows={8} />
            </SurfaceCard>
          ) : selected ? (
            <div className='flex flex-col gap-6 lg:col-span-8'>
              <SurfaceCard className='flex flex-col gap-4 p-6'>
                <div className='-mt-1 flex flex-col justify-between gap-3 rounded-lg bg-surface-muted-light/30 p-3 sm:flex-row sm:items-center'>
                  <div className='flex min-w-0 items-center gap-3'>
                    <div className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary-fixed text-secondary'>
                      <MaterialIcon
                        name={deptIcon(selectedDepth - 1, children.length > 0)}
                        size={24}
                      />
                    </div>
                    <div className='min-w-0'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <h2 className='font-headline-md'>{selected.name}</h2>
                        <Badge
                          tone={selected.enabled ? 'success' : 'destructive'}
                          className='gap-1 rounded-full'
                        >
                          <span
                            className={cn(
                              'size-1.5 rounded-full',
                              selected.enabled
                                ? 'bg-status-success'
                                : 'bg-status-destructive'
                            )}
                          />
                          {selected.enabled
                            ? t('departments.statusActive')
                            : t('departments.disabledTag')}
                        </Badge>
                        <span className='rounded bg-surface-subtle-light px-1.5 py-0.5 font-code-sm text-foreground-muted-light'>
                          {selected.code}
                        </span>
                      </div>
                      <div className='mt-1.5 flex flex-wrap items-center gap-3'>
                        <div className='flex min-w-0 items-center gap-2 font-body-sm text-foreground-muted-light'>
                          <span className='shrink-0'>
                            {t('departments.leader')}：
                          </span>
                          {selectedManager ? (
                            <UserIdentity
                              size='sm'
                              user={selectedManager}
                              showDepartment={false}
                              showPosition
                              className='gap-2'
                            />
                          ) : (
                            <strong className='font-medium text-foreground'>
                              {t('common.dash')}
                            </strong>
                          )}
                        </div>
                        <span className='text-foreground-muted-light'>·</span>
                        <span className='font-body-sm text-foreground-muted-light'>
                          {t('departments.createdAt')}
                          {'：'}
                          {selected.createdAt
                            ? formatDateTime(selected.createdAt, i18n.language)
                            : t('common.dash')}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className='flex flex-wrap items-center gap-1 self-end sm:self-center'>
                    <Button
                      variant='secondary'
                      size='sm'
                      onClick={() => {
                        if (!selected.enabled) {
                          toggle.mutate({ id: selected.id, enabled: true })
                          return
                        }
                        setCascade({ department: selected, mode: 'disable' })
                      }}
                    >
                      <MaterialIcon
                        name={selected.enabled ? 'pause_circle' : 'play_circle'}
                        size={16}
                      />
                      {selected.enabled
                        ? t('departments.disableDept')
                        : t('departments.enableDept')}
                    </Button>
                    <Button
                      variant='ghost'
                      size='sm'
                      title={t('departments.deleteBlocked')}
                      className='bg-status-destructive-bg-light text-status-destructive hover:bg-status-destructive hover:text-white'
                      onClick={() =>
                        setCascade({ department: selected, mode: 'delete' })
                      }
                    >
                      <MaterialIcon name='delete' size={16} />
                      {t('departments.deleteDept')}
                    </Button>
                    <Button size='sm' onClick={() => setEditing(selected)}>
                      <MaterialIcon name='edit' size={16} />
                      {t('departments.editProfile')}
                    </Button>
                  </div>
                </div>
                <div className='grid grid-cols-2 gap-4 rounded-lg bg-surface-muted-light/60 p-4 sm:grid-cols-4'>
                  <div className='flex flex-col gap-2'>
                    <div className='font-label-sm text-foreground-muted-light'>
                      {t('departments.codeField')}
                    </div>
                    <div className='flex items-center gap-1'>
                      <span className='font-code-sm font-semibold'>
                        {selected.code}
                      </span>
                      <button
                        type='button'
                        title={t('departments.copyCode')}
                        className='text-foreground-muted-light hover:text-secondary'
                        onClick={() => void copyDepartmentCode(selected.code)}
                      >
                        <MaterialIcon name='content_copy' size={14} />
                      </button>
                    </div>
                  </div>
                  <div className='flex flex-col gap-2'>
                    <div className='font-label-sm text-foreground-muted-light'>
                      {t('departments.parentField')}
                    </div>
                    <div className='flex items-center gap-1 font-medium'>
                      <MaterialIcon
                        name='corporate_fare'
                        size={16}
                        className='text-foreground-muted-light'
                      />
                      <span>{selected.parent || t('common.dash')}</span>
                    </div>
                  </div>
                  <div className='flex flex-col gap-2'>
                    <div className='font-label-sm text-foreground-muted-light'>
                      {t('departments.sortField')}
                    </div>
                    <div className='font-medium'>
                      {t('departments.sortAsc', { order: selected.sortOrder })}
                    </div>
                  </div>
                  <div className='flex flex-col gap-2'>
                    <div className='font-label-sm text-foreground-muted-light'>
                      {t('departments.leaderField')}
                    </div>
                    <div className='font-medium'>
                      {selectedManager ? (
                        <UserIdentity
                          size='sm'
                          user={selectedManager}
                          showDepartment={false}
                          showPosition
                        />
                      ) : (
                        t('common.dash')
                      )}
                    </div>
                  </div>
                  <div className='flex flex-col gap-2'>
                    <div className='font-label-sm text-foreground-muted-light'>
                      {t('departments.phoneField')}
                    </div>
                    <div className='font-code-sm'>
                      {selected.phone || t('common.dash')}
                    </div>
                  </div>
                  <div className='flex flex-col gap-2'>
                    <div className='font-label-sm text-foreground-muted-light'>
                      {t('departments.distribution')}
                    </div>
                    <div>
                      <strong className='font-semibold text-secondary'>
                        {selectedMembers}
                      </strong>{' '}
                      {t('departments.unitPeople')}{' '}
                      <span className='font-label-sm text-foreground-muted-light'>
                        {t('departments.distributionSplit', {
                          direct: selected.members,
                          total: selectedMembers,
                        })}
                      </span>
                    </div>
                  </div>
                  <div className='flex flex-col gap-2 sm:col-span-2'>
                    <div className='font-label-sm text-foreground-muted-light'>
                      {t('departments.duty')}
                    </div>
                    <p className='font-body-sm leading-relaxed text-on-surface-variant'>
                      {selected.description || t('common.dash')}
                    </p>
                  </div>
                </div>
                <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                  <div className='flex items-center gap-4 rounded-lg bg-surface-container-low p-3'>
                    <div className='rounded-lg bg-status-success-bg-light p-2 text-status-success'>
                      <MaterialIcon name='group_add' size={24} />
                    </div>
                    <div>
                      <div className='font-label-sm text-foreground-muted-light'>
                        {t('departments.capacityTitle')}
                      </div>
                      <div className='font-headline-sm'>
                        {selected.members} /{' '}
                        {selected.capacity ?? t('common.dash')}{' '}
                        {selectedCapacity === 'none' ? null : (
                          <span
                            className={cn(
                              'font-label-sm font-normal',
                              selectedCapacity === 'ample' &&
                                'text-status-success',
                              selectedCapacity === 'tight' &&
                                'text-status-warning',
                              selectedCapacity === 'full' &&
                                'text-status-destructive'
                            )}
                          >
                            {selectedCapacity === 'ample'
                              ? t('departments.capacityAmple')
                              : selectedCapacity === 'tight'
                                ? t('departments.capacityTight')
                                : t('departments.capacityFull')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className='flex items-center gap-4 rounded-lg bg-surface-container-low p-3'>
                    <div className='rounded-lg bg-secondary-fixed p-2 text-secondary'>
                      <MaterialIcon name='security' size={24} />
                    </div>
                    <div>
                      <div className='font-label-sm text-foreground-muted-light'>
                        {t('departments.isolationTitle')}
                      </div>
                      <div className='font-headline-sm'>
                        {t('departments.isolationValue')}
                      </div>
                    </div>
                  </div>
                </div>
              </SurfaceCard>
              <SurfaceCard className='flex flex-col gap-4 p-6'>
                <div className='flex flex-col justify-between gap-3 sm:flex-row sm:items-center'>
                  <div className='flex items-center gap-2'>
                    <h3 className='font-headline-sm'>
                      {t('departments.children')}
                    </h3>
                    <Badge className='rounded-full bg-surface-container font-code-sm text-on-secondary-fixed'>
                      {t('departments.childCount', { count: children.length })}
                    </Badge>
                  </div>
                  <div className='flex flex-wrap items-center gap-2'>
                    <div className='relative'>
                      <MaterialIcon
                        name='search'
                        size={16}
                        className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
                      />
                      <Input
                        value={childQuery}
                        placeholder={t('departments.searchChildren')}
                        onChange={(event) => setChildQuery(event.target.value)}
                        className='h-8 w-48 border-input bg-transparent pl-8 shadow-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20'
                      />
                    </div>
                    <Select
                      value={childStatus}
                      onValueChange={(value) =>
                        setChildStatus(value as ChildStatus)
                      }
                    >
                      <SelectTrigger className='h-8 border-input bg-transparent shadow-none'>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position='popper'>
                        <SelectGroup>
                          <SelectItem value='all'>
                            {t('departments.statusAll')}
                          </SelectItem>
                          <SelectItem value='active'>
                            {t('departments.statusNormal')}
                          </SelectItem>
                          <SelectItem value='inactive'>
                            {t('departments.statusInactive')}
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <Button
                      size='sm'
                      className='bg-secondary text-on-secondary hover:bg-secondary/90'
                      onClick={() => setEditing({ parentId: selected.id })}
                    >
                      <MaterialIcon name='add' size={16} />
                      {t('departments.addChildBtn')}
                    </Button>
                  </div>
                </div>
                {children.length === 0 ? (
                  <EmptyPanel
                    dense
                    title={t('common.empty')}
                    description={t('departments.children')}
                  />
                ) : visibleChildren.length === 0 ? (
                  <EmptyPanel
                    dense
                    title={t('common.empty')}
                    description={t('common.noResult')}
                  />
                ) : (
                  <ScrollTable
                    minWidth={960}
                    className='rounded-lg border-0 bg-surface-muted-light/40'
                  >
                    <thead>
                      <tr>
                        <TableTh>{t('departments.colName')}</TableTh>
                        <TableTh>{t('departments.colCode')}</TableTh>
                        <TableTh>{t('departments.colManager')}</TableTh>
                        <TableTh>{t('departments.colHeadcount')}</TableTh>
                        <TableTh className='text-center'>
                          {t('departments.sort')}
                        </TableTh>
                        <TableTh>{t('common.status')}</TableTh>
                        <StickyActionTh className='text-right'>
                          {t('common.actions')}
                        </StickyActionTh>
                      </tr>
                    </thead>
                    <tbody className='font-body-sm'>
                      {visibleChildren.map((item) => {
                        const ownerManager = departmentManagerIdentity(item)
                        return (
                          <tr
                            key={item.id}
                            className='h-12 hover:bg-surface-subtle-light'
                          >
                            <TableTd>
                              <button
                                type='button'
                                className='flex items-center gap-1.5 text-left'
                                onClick={() => selectDepartment(item.id)}
                              >
                                <MaterialIcon
                                  name='subdirectory_arrow_right'
                                  size={18}
                                  className='text-secondary'
                                />
                                <span className='font-medium'>{item.name}</span>
                                <span className='rounded bg-surface-container px-1.5 py-0.5 font-code-sm text-[11px] text-foreground-muted-light'>
                                  {t('departments.levelTag', {
                                    level: deptDepth(item.id, flat) + 1,
                                  })}
                                </span>
                              </button>
                            </TableTd>
                            <TableTd className='font-code-sm text-on-surface-variant'>
                              {item.code}
                            </TableTd>
                            <TableTd>
                              {ownerManager ? (
                                <UserIdentity
                                  size='sm'
                                  user={ownerManager}
                                  showDepartment={false}
                                  showPosition
                                />
                              ) : (
                                t('common.dash')
                              )}
                            </TableTd>
                            <TableTd>
                              {t('departments.headcountCell', {
                                people: item.members,
                                positions: item.positionCount ?? 0,
                              })}
                            </TableTd>
                            <TableTd className='text-center font-code-sm'>
                              {item.sortOrder}
                            </TableTd>
                            <TableTd>
                              <Badge
                                tone={item.enabled ? 'success' : 'destructive'}
                                className='gap-1 rounded-full'
                              >
                                <span
                                  className={cn(
                                    'size-1.5 rounded-full',
                                    item.enabled
                                      ? 'bg-status-success'
                                      : 'bg-status-destructive'
                                  )}
                                />
                                {item.enabled
                                  ? t('departments.statusNormal')
                                  : t('departments.statusInactive')}
                              </Badge>
                            </TableTd>
                            <StickyActionTd className='text-right'>
                              <div className='inline-flex items-center gap-1'>
                                <button
                                  type='button'
                                  title={t('departments.editTitle')}
                                  className='inline-flex size-7 items-center justify-center rounded text-secondary hover:bg-surface-container'
                                  onClick={() => setEditing(item)}
                                >
                                  <MaterialIcon name='edit' size={16} />
                                </button>
                                <button
                                  type='button'
                                  title={t('departments.addDescendant')}
                                  className='inline-flex size-7 items-center justify-center rounded text-foreground-muted-light hover:bg-surface-container hover:text-foreground'
                                  onClick={() =>
                                    setEditing({ parentId: item.id })
                                  }
                                >
                                  <MaterialIcon
                                    name='arrows_output'
                                    size={16}
                                  />
                                </button>
                                <button
                                  type='button'
                                  title={t('departments.moveTitle')}
                                  className='inline-flex size-7 items-center justify-center rounded text-foreground-muted-light hover:bg-surface-container hover:text-foreground'
                                  onClick={() => setEditing(item)}
                                >
                                  <MaterialIcon
                                    name='drive_file_move'
                                    size={16}
                                  />
                                </button>
                                <button
                                  type='button'
                                  title={t('departments.deleteTitle')}
                                  className='inline-flex size-7 items-center justify-center rounded text-foreground-muted-light hover:bg-status-destructive-bg-light hover:text-status-destructive'
                                  onClick={() =>
                                    setCascade({
                                      department: item,
                                      mode: 'delete',
                                    })
                                  }
                                >
                                  <MaterialIcon name='delete' size={16} />
                                </button>
                              </div>
                            </StickyActionTd>
                          </tr>
                        )
                      })}
                    </tbody>
                  </ScrollTable>
                )}
                <div className='flex flex-wrap items-center justify-between gap-2 pt-1 font-body-sm text-foreground-muted-light'>
                  <div className='flex items-center gap-1.5 text-[12px]'>
                    <MaterialIcon
                      name='info'
                      size={16}
                      className='text-status-info'
                    />
                    <span>{t('departments.prdHint')}</span>
                  </div>
                  <span className='font-code-sm'>
                    {t('departments.rangeLabel', {
                      from: visibleFrom,
                      to: visibleChildren.length,
                      total: visibleChildren.length,
                    })}
                  </span>
                </div>
              </SurfaceCard>
            </div>
          ) : (
            <SurfaceCard className='p-6 lg:col-span-8'>
              <EmptyPanel
                title={t('common.empty')}
                description={t('common.noResult')}
              />
            </SurfaceCard>
          )}
        </div>
      </PageStatus>
      {editing ? (
        <DepartmentForm
          existing={'id' in editing ? editing : undefined}
          parentId={'id' in editing ? editing.parentId : editing.parentId}
          items={flat}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined)
            void invalidate()
          }}
        />
      ) : null}
      {cascade ? (
        <DepartmentCascadeDialog
          department={cascade.department}
          items={flat}
          initialMode={cascade.mode}
          pending={toggle.isPending || remove.isPending}
          onClose={() => setCascade(undefined)}
          onDisable={() =>
            toggle.mutate({ id: cascade.department.id, enabled: false })
          }
          onDelete={() => remove.mutate(cascade.department.id)}
        />
      ) : null}
    </div>
  )
}

function DeptTree({
  nodes,
  depth,
  searching,
  collapsed,
  selectedId,
  onSelect,
  onToggle,
  onAdd,
}: {
  nodes: DeptNode[]
  depth: number
  searching: boolean
  collapsed: Set<string>
  selectedId?: string
  onSelect: (id: string) => void
  onToggle: (id: string) => void
  onAdd: (id: string) => void
}) {
  const { t } = useTranslation()
  if (!nodes.length) return null
  return (
    <div className={cn(depth > 0 && 'ml-2.5 pl-4')}>
      <div className='flex flex-col gap-0.5'>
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
                  'group flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-1 py-1.5 text-left transition-colors',
                  active
                    ? 'bg-secondary-fixed text-on-secondary-fixed shadow-xs'
                    : 'hover:bg-surface-subtle-light',
                  !node.enabled && 'opacity-70'
                )}
              >
                <span className='flex min-w-0 items-center gap-1.5'>
                  {hasChildren ? (
                    <button
                      type='button'
                      className='inline-flex size-4 shrink-0 items-center justify-center'
                      aria-label={
                        open
                          ? t('departments.collapseAll')
                          : t('departments.expandAll')
                      }
                      onClick={(event) => {
                        event.stopPropagation()
                        onToggle(node.id)
                      }}
                    >
                      <MaterialIcon
                        name={open ? 'expand_more' : 'chevron_right'}
                        size={18}
                        className={cn(
                          active
                            ? 'text-on-secondary-fixed'
                            : 'text-foreground-muted-light'
                        )}
                      />
                    </button>
                  ) : (
                    <span className='inline-flex size-4 shrink-0 items-center justify-center text-xs text-outline-variant'>
                      •
                    </span>
                  )}
                  <MaterialIcon
                    name={deptIcon(depth, hasChildren)}
                    size={depth >= 2 ? 16 : 18}
                    className={cn(
                      active || depth === 0
                        ? 'text-secondary'
                        : 'text-foreground-muted-light'
                    )}
                  />
                  <span
                    className={cn(
                      'truncate',
                      depth >= 2 ? 'font-body-sm' : 'font-body-md',
                      (active || hasChildren) && 'font-medium',
                      !node.enabled && 'line-through'
                    )}
                  >
                    {node.name}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 font-code-sm',
                      active
                        ? 'text-on-secondary-fixed/80'
                        : 'text-foreground-muted-light'
                    )}
                  >
                    {node.code}
                  </span>
                </span>
                <span className='flex shrink-0 items-center gap-1'>
                  {active ? (
                    <Badge className='rounded bg-surface-container-lowest px-1.5 py-0 font-semibold text-secondary'>
                      {t('departments.current')}
                    </Badge>
                  ) : null}
                  {!node.enabled ? (
                    <Badge
                      tone='destructive'
                      className='px-1.5 py-0 text-[11px]'
                    >
                      {t('departments.disabledTag')}
                    </Badge>
                  ) : null}
                  <span className='relative inline-flex h-6 min-w-6 shrink-0 items-center justify-end'>
                    {!active && node.enabled && !hasChildren ? (
                      <span
                        className={cn(
                          'font-code-sm text-foreground-muted-light transition-opacity',
                          'group-hover:opacity-0'
                        )}
                      >
                        {t('departments.memberShort', { count: node.members })}
                      </span>
                    ) : null}
                    <button
                      type='button'
                      title={t('departments.addSubTitle')}
                      className={cn(
                        'inline-flex size-6 items-center justify-center rounded text-foreground-muted-light transition-opacity hover:bg-surface-container hover:text-foreground',
                        active
                          ? 'text-on-secondary-fixed hover:bg-surface-container-lowest/40'
                          : cn(
                              'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100',
                              node.enabled &&
                                !hasChildren &&
                                'absolute inset-y-0 right-0'
                            )
                      )}
                      onClick={(event) => {
                        event.stopPropagation()
                        onAdd(node.id)
                      }}
                    >
                      <MaterialIcon name='add' size={14} />
                    </button>
                  </span>
                </span>
              </div>
              {hasChildren && open ? (
                <DeptTree
                  nodes={node.children}
                  depth={depth + 1}
                  searching={searching}
                  collapsed={collapsed}
                  selectedId={selectedId}
                  onSelect={onSelect}
                  onToggle={onToggle}
                  onAdd={onAdd}
                />
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function descendantIds(rootId: string, items: Department[]) {
  if (!rootId) return new Set<string>()
  const children = new Map<string, string[]>()
  for (const item of items) {
    if (!item.parentId) continue
    const list = children.get(item.parentId) ?? []
    list.push(item.id)
    children.set(item.parentId, list)
  }
  const blocked = new Set<string>()
  const stack = [rootId]
  while (stack.length) {
    const current = stack.pop()!
    for (const child of children.get(current) ?? []) {
      if (blocked.has(child)) continue
      blocked.add(child)
      stack.push(child)
    }
  }
  return blocked
}

const NAME_MAX = 32
const CODE_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/
const fieldInput =
  'h-9 rounded-lg border-input bg-transparent shadow-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20'

function deptDepth(id: string | undefined, items: Department[]) {
  if (!id) return 0
  const byId = new Map(items.map((item) => [item.id, item]))
  let depth = 0
  const seen = new Set<string>()
  let cursor = byId.get(id)
  while (
    cursor?.parentId &&
    byId.has(cursor.parentId) &&
    !seen.has(cursor.id)
  ) {
    seen.add(cursor.id)
    depth += 1
    cursor = byId.get(cursor.parentId)
  }
  return depth
}

function ancestorNames(id: string | undefined, items: Department[]) {
  if (!id) return [] as string[]
  const byId = new Map(items.map((item) => [item.id, item]))
  const names: string[] = []
  const seen = new Set<string>()
  let cursor = byId.get(id)
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id)
    names.unshift(cursor.name)
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined
  }
  return names
}

function flattenDeptNodes(items: Department[]) {
  const rows: { node: DeptNode; depth: number }[] = []
  const walk = (nodes: DeptNode[], depth: number) => {
    for (const node of nodes) {
      rows.push({ node, depth })
      walk(node.children, depth + 1)
    }
  }
  walk(buildDeptTree(items), 0)
  return rows
}

function formatUser(user: User) {
  const meta = [user.department, user.jobTitle].filter(Boolean).join(' · ')
  const name = userDisplayName(user)
  return meta ? `${name} · ${meta}` : name
}

function downloadCsv(filename: string, rows: string[][]) {
  const body = rows
    .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
    .join('\n')
  const blob = new Blob([`\uFEFF${body}`], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function useDialogDismiss(onClose: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
}

function StatusSwitch({
  checked,
  onCheckedChange,
  id,
  label,
}: {
  checked: boolean
  onCheckedChange: (value: boolean) => void
  id: string
  label: string
}) {
  return (
    <button
      id={id}
      type='button'
      role='switch'
      aria-checked={checked}
      aria-label={label}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors',
        checked ? 'bg-secondary' : 'bg-surface-container-high'
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 left-0.5 size-5 rounded-full border border-border bg-white transition-transform',
          checked && 'translate-x-5'
        )}
      />
    </button>
  )
}

function RequiredMark() {
  return <span className='font-bold text-status-destructive'>*</span>
}

function DepartmentForm({
  existing,
  parentId,
  items,
  onClose,
  onSaved,
}: {
  existing?: Department
  parentId?: string
  items: Department[]
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  useDialogDismiss(onClose)
  const [draft, setDraft] = useState<Department>(
    existing ?? {
      id: '',
      code: '',
      name: '',
      parentId,
      parent: '',
      sortOrder: 0,
      enabled: true,
      members: 0,
      managerUserId: undefined,
      phone: '',
      description: '',
      capacity: undefined,
    }
  )
  const [treeOpen, setTreeOpen] = useState(true)
  const [managerOpen, setManagerOpen] = useState(false)
  const [managerQuery, setManagerQuery] = useState('')
  const [pickedManager, setPickedManager] = useState<User | undefined>()
  const deferredManagerQuery = useDeferredValue(managerQuery.trim())
  const managerSearch = useQuery({
    queryKey: ['users', 'department-manager-search', deferredManagerQuery],
    queryFn: () =>
      usersApi.page({
        current: 1,
        size: 20,
        keyword: deferredManagerQuery || undefined,
        status: 1,
      }),
    enabled: managerOpen,
    staleTime: 30_000,
  })
  const blocked = useMemo(
    () => descendantIds(draft.id, items),
    [draft.id, items]
  )
  const rows = useMemo(() => flattenDeptNodes(items), [items])
  const parentPath = ancestorNames(draft.parentId, items)
  const level = draft.id
    ? deptDepth(draft.id, items) + 1
    : draft.parentId
      ? deptDepth(draft.parentId, items) + 2
      : 1
  const codeValid = CODE_PATTERN.test(draft.code.trim())
  const codeTaken = items.some(
    (item) =>
      item.id !== draft.id &&
      item.code.trim().toLowerCase() === draft.code.trim().toLowerCase()
  )
  const codeLocked = Boolean(existing)
  const canSave =
    draft.name.trim().length > 0 &&
    draft.name.trim().length <= NAME_MAX &&
    draft.code.trim().length > 0 &&
    (codeLocked || (codeValid && !codeTaken))
  const selectedUser =
    pickedManager?.id === draft.managerUserId ? pickedManager : undefined
  const managerLabel = selectedUser
    ? formatUser(selectedUser)
    : existing?.manager && existing.managerUserId === draft.managerUserId
      ? `${existing.manager.name} (${existing.manager.code})`
      : ''
  const managerMatches = managerSearch.data?.records ?? []
  const save = useMutation({
    mutationFn: () =>
      departmentsApi.save(
        {
          ...draft,
          name: draft.name.trim(),
          code: draft.code.trim(),
          parentId: draft.parentId || undefined,
          managerUserId: draft.managerUserId || undefined,
        },
        Boolean(existing)
      ),
    onSuccess: onSaved,
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4'>
      <button
        type='button'
        className='absolute inset-0 bg-foreground/20 backdrop-blur-[2px] dark:bg-black/50'
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='dept-form-title'
        className='relative z-10 my-auto flex max-h-[90vh] w-full max-w-160 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl'
      >
        <div className='flex items-start justify-between gap-3 border-b border-border px-6 pt-6 pb-4'>
          <div className='flex min-w-0 items-center gap-3'>
            <div className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
              <MaterialIcon name='domain_add' size={20} />
            </div>
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-2'>
                <h2
                  id='dept-form-title'
                  className='font-headline-sm text-foreground'
                >
                  {existing
                    ? t('departments.formTitleEdit')
                    : t('departments.formTitleCreate')}
                </h2>
                <Badge className='bg-muted text-muted-foreground'>
                  {t('departments.formBadge')}
                </Badge>
              </div>
              <p className='mt-0.5 font-body-sm text-muted-foreground'>
                {t('departments.formSubtitle')}
              </p>
            </div>
          </div>
          <div className='flex shrink-0 items-center gap-1'>
            {existing?.id ? (
              <span className='rounded bg-sky-500/15 px-2 py-1 font-code-sm text-sky-700 dark:text-sky-300'>
                {t('departments.recordId', { id: existing.id })}
              </span>
            ) : null}
            <button
              type='button'
              className='flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground'
              aria-label={t('common.close')}
              onClick={onClose}
            >
              <MaterialIcon name='close' size={18} />
            </button>
          </div>
        </div>

        <div className='flex flex-col gap-4 overflow-y-auto px-6 py-4'>
          <div className='flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3'>
            <MaterialIcon
              name='verified_user'
              size={18}
              className='mt-0.5 text-amber-700 dark:text-amber-300'
            />
            <div className='flex flex-col gap-0.5'>
              <div className='font-label-sm font-medium text-amber-950 dark:text-amber-100'>
                {t('departments.topologyTitle')}
              </div>
              <p className='font-body-sm text-amber-900/80 dark:text-amber-100/80'>
                {t('departments.topologyBody')}
              </p>
            </div>
          </div>

          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
            <div className='flex flex-col gap-2'>
              <div className='flex items-center justify-between gap-2'>
                <Label className='flex items-center gap-0.5 font-label-sm'>
                  <span>{t('departments.name')}</span>
                  <RequiredMark />
                </Label>
                <span className='font-code-sm text-muted-foreground'>
                  {t('departments.nameCount', {
                    count: draft.name.length,
                    max: NAME_MAX,
                  })}
                </span>
              </div>
              <Input
                value={draft.name}
                maxLength={NAME_MAX}
                className={fieldInput}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
              />
              <p className='font-code-sm text-muted-foreground'>
                {t('departments.nameHint')}
              </p>
            </div>
            <div className='flex flex-col gap-2'>
              <div className='flex items-center justify-between gap-2'>
                <Label className='flex items-center gap-0.5 font-label-sm'>
                  <span>{t('departments.codeLabel')}</span>
                  <RequiredMark />
                </Label>
                {draft.code && codeValid && !codeTaken ? (
                  <span className='inline-flex items-center gap-0.5 font-label-sm text-status-success'>
                    <MaterialIcon name='check_circle' size={12} />
                    {t('departments.codeValid')}
                  </span>
                ) : draft.code && !codeValid ? (
                  <span className='font-label-sm text-status-destructive'>
                    {t('departments.codeInvalid')}
                  </span>
                ) : draft.code && codeTaken && !codeLocked ? (
                  <span className='font-label-sm text-status-destructive'>
                    {t('departments.codeTaken')}
                  </span>
                ) : null}
              </div>
              <Input
                value={draft.code}
                disabled={codeLocked}
                className={cn(fieldInput, 'font-code-sm uppercase')}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    code: event.target.value.toUpperCase(),
                  })
                }
              />
              <p className='font-code-sm text-muted-foreground'>
                {t('departments.codeHint')}
              </p>
            </div>
          </div>

          <div className='flex flex-col gap-2'>
            <div className='flex items-center justify-between gap-2'>
              <Label className='flex items-center gap-0.5 font-label-sm'>
                <span>{t('departments.parentTree')}</span>
                <RequiredMark />
              </Label>
              <span className='inline-flex items-center gap-1 font-label-sm text-primary'>
                <MaterialIcon name='account_tree' size={14} />
                {t('departments.depthLabel', { level })}
              </span>
            </div>
            <div className='overflow-hidden rounded-lg border border-border bg-muted/30'>
              <button
                type='button'
                className='flex h-9 w-full items-center justify-between gap-2 px-3 text-left hover:bg-muted/60'
                aria-expanded={treeOpen}
                aria-label={t('departments.toggleParentTree')}
                onClick={() => setTreeOpen((open) => !open)}
              >
                <span className='flex min-w-0 items-center gap-2'>
                  <MaterialIcon
                    name={parentPath.length ? 'folder_open' : 'corporate_fare'}
                    size={16}
                    className='text-primary'
                  />
                  <span className='truncate font-body-sm font-medium text-foreground'>
                    {parentPath.length
                      ? parentPath.join(' / ')
                      : t('departments.rootOption')}
                  </span>
                  {parentPath.length ? (
                    <Badge className='shrink-0 bg-primary/15 text-primary'>
                      {t('departments.directParent')}
                    </Badge>
                  ) : null}
                </span>
                <MaterialIcon
                  name='expand_more'
                  size={18}
                  className={cn(
                    'text-muted-foreground transition-transform',
                    treeOpen && 'rotate-180'
                  )}
                />
              </button>
              {treeOpen ? (
                <div className='flex max-h-48 flex-col gap-1 overflow-y-auto border-t border-border bg-background p-2'>
                  <button
                    type='button'
                    className={cn(
                      'flex items-center justify-between rounded px-2 py-1.5 text-left',
                      !draft.parentId ? 'bg-primary/10' : 'hover:bg-muted/60'
                    )}
                    onClick={() =>
                      setDraft({ ...draft, parentId: undefined, parent: '' })
                    }
                  >
                    <span className='flex items-center gap-1.5'>
                      <MaterialIcon
                        name='corporate_fare'
                        size={16}
                        className={cn(
                          !draft.parentId
                            ? 'text-primary'
                            : 'text-muted-foreground'
                        )}
                      />
                      <span
                        className={cn(
                          'font-body-sm font-medium',
                          !draft.parentId ? 'text-primary' : 'text-foreground'
                        )}
                      >
                        {t('departments.rootOption')}
                      </span>
                    </span>
                    {!draft.parentId ? (
                      <MaterialIcon
                        name='check'
                        size={16}
                        className='text-primary'
                      />
                    ) : (
                      <span className='font-label-sm text-muted-foreground'>
                        {t('departments.levelRoot')}
                      </span>
                    )}
                  </button>
                  {rows.map(({ node, depth }) => {
                    const self = Boolean(draft.id) && node.id === draft.id
                    const descendant = blocked.has(node.id)
                    const locked = self || descendant
                    const selected = draft.parentId === node.id
                    return (
                      <button
                        key={node.id}
                        type='button'
                        disabled={locked}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded py-1.5 pr-2 text-left',
                          locked && 'cursor-not-allowed bg-muted/40 opacity-40',
                          !locked && selected && 'bg-primary/10',
                          !locked && !selected && 'hover:bg-muted/60'
                        )}
                        style={{ paddingLeft: 8 + depth * 16 }}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            parentId: node.id,
                            parent: node.name,
                          })
                        }
                      >
                        <span className='flex min-w-0 items-center gap-1.5'>
                          {depth > 0 ? (
                            <span className='font-code-sm text-muted-foreground'>
                              └─
                            </span>
                          ) : null}
                          <MaterialIcon
                            name={
                              locked
                                ? 'lock'
                                : depth === 0
                                  ? 'corporate_fare'
                                  : selected
                                    ? 'folder_open'
                                    : 'folder'
                            }
                            size={16}
                            className={cn(
                              selected && !locked
                                ? 'text-primary'
                                : 'text-muted-foreground'
                            )}
                          />
                          <span
                            className={cn(
                              'truncate font-body-sm text-foreground',
                              locked && 'text-muted-foreground line-through',
                              selected && !locked && 'font-medium text-primary'
                            )}
                          >
                            {node.name}
                            {self
                              ? ` (${t('departments.currentNode')})`
                              : descendant
                                ? ` (${t('departments.childNode')})`
                                : ''}
                          </span>
                        </span>
                        {locked ? (
                          <span className='shrink-0 font-label-sm text-red-600 dark:text-red-300'>
                            {self
                              ? t('departments.selfLocked')
                              : t('departments.descendantLocked')}
                          </span>
                        ) : selected ? (
                          <MaterialIcon
                            name='check'
                            size={16}
                            className='text-primary'
                          />
                        ) : (
                          <span className='shrink-0 font-label-sm text-muted-foreground'>
                            {depth === 0
                              ? t('departments.levelRoot')
                              : t('departments.levelN', { level: depth })}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
            <div className='flex flex-col gap-2'>
              <div className='flex items-center gap-2'>
                <Label className='font-label-sm'>
                  {t('departments.managerLabel')}
                </Label>
              </div>
              <div className='relative'>
                <MaterialIcon
                  name='search'
                  size={18}
                  className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground'
                />
                <Input
                  value={managerOpen ? managerQuery : managerLabel}
                  placeholder={t('departments.managerSearch')}
                  className={cn(fieldInput, 'pr-8 pl-8')}
                  onFocus={() => {
                    setManagerOpen(true)
                    setManagerQuery('')
                  }}
                  onBlur={() => setManagerOpen(false)}
                  onChange={(event) => {
                    setManagerQuery(event.target.value)
                    setManagerOpen(true)
                  }}
                />
                {draft.managerUserId && !managerOpen ? (
                  <button
                    type='button'
                    className='absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground'
                    aria-label={t('departments.clearManager')}
                    onClick={() => {
                      setDraft({ ...draft, managerUserId: undefined })
                      setPickedManager(undefined)
                    }}
                  >
                    <MaterialIcon name='close' size={16} />
                  </button>
                ) : null}
                {managerOpen ? (
                  <div className='absolute z-20 mt-1 max-h-40 w-full overflow-y-auto rounded-lg border border-border bg-popover text-popover-foreground shadow-md'>
                    {managerSearch.isPending ? (
                      <p className='px-3 py-2 font-body-sm text-muted-foreground'>
                        {t('common.loading')}
                      </p>
                    ) : managerMatches.length === 0 ? (
                      <p className='px-3 py-2 font-body-sm text-muted-foreground'>
                        {t('departments.managerEmpty')}
                      </p>
                    ) : (
                      managerMatches.map((user) => (
                        <button
                          key={user.id}
                          type='button'
                          className='flex w-full px-3 py-2 text-left hover:bg-muted'
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setDraft({ ...draft, managerUserId: user.id })
                            setPickedManager(user)
                            setManagerOpen(false)
                            setManagerQuery('')
                          }}
                        >
                          <UserIdentity
                            size='sm'
                            user={toUserIdentity(user)}
                            emptyMeta={t('common.dash')}
                          />
                        </button>
                      ))
                    )}
                  </div>
                ) : null}
              </div>
              {selectedUser ? (
                <div className='flex items-center gap-1.5 pt-0.5'>
                  <span
                    className={cn(
                      'size-2 rounded-full',
                      selectedUser.enabled ? 'bg-emerald-500' : 'bg-red-500'
                    )}
                  />
                  <span className='font-label-sm text-muted-foreground'>
                    {selectedUser.enabled
                      ? t('departments.managerOnDuty')
                      : t('departments.managerOffDuty')}
                  </span>
                </div>
              ) : null}
            </div>
            <div className='flex flex-col gap-2'>
              <Label className='font-label-sm'>
                {t('departments.sortLabel')}
              </Label>
              <div className='flex h-9 items-center overflow-hidden rounded-lg border border-input bg-transparent'>
                <button
                  type='button'
                  className='flex h-full w-9 items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground'
                  aria-label={t('departments.sortDecrease')}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      sortOrder: Math.max(0, (draft.sortOrder || 0) - 1),
                    })
                  }
                >
                  <MaterialIcon name='remove' size={16} />
                </button>
                <input
                  type='number'
                  min={0}
                  aria-label={t('departments.sortLabel')}
                  className='h-full w-full bg-transparent text-center font-code-sm text-foreground outline-none'
                  value={String(draft.sortOrder)}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      sortOrder: Math.max(0, Number(event.target.value) || 0),
                    })
                  }
                />
                <button
                  type='button'
                  className='flex h-full w-9 items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground'
                  aria-label={t('departments.sortIncrease')}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      sortOrder: (draft.sortOrder || 0) + 1,
                    })
                  }
                >
                  <MaterialIcon name='add' size={16} />
                </button>
              </div>
              <p className='font-code-sm text-muted-foreground'>
                {t('departments.sortHint')}
              </p>
            </div>
          </div>

          <div className='flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-3'>
            <div className='flex flex-col gap-0.5'>
              <div className='flex flex-wrap items-center gap-2'>
                <span className='font-label-md font-medium text-foreground'>
                  {t('departments.statusTitle')}
                </span>
                <Badge
                  className={cn(
                    'rounded-full',
                    draft.enabled
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-500/15 text-red-700 dark:text-red-300'
                  )}
                >
                  {draft.enabled
                    ? t('departments.statusOn')
                    : t('departments.statusOff')}
                </Badge>
              </div>
              <p className='font-body-sm text-muted-foreground'>
                {t('departments.statusHint')}
              </p>
            </div>
            <StatusSwitch
              id='dept-enabled'
              label={t('departments.statusTitle')}
              checked={draft.enabled}
              onCheckedChange={(value) =>
                setDraft({ ...draft, enabled: value })
              }
            />
          </div>
        </div>

        <div className='flex items-center justify-end gap-2 border-t border-border bg-muted/50 px-6 py-4'>
          <Button variant='outline' onClick={onClose}>
            {t('departments.cancelChanges')}
          </Button>
          <Button
            isLoading={save.isPending}
            disabled={!canSave}
            leftIcon={<MaterialIcon name='save' size={16} />}
            onClick={() => save.mutate()}
          >
            {t('departments.saveConfig')}
          </Button>
        </div>
      </div>
    </div>
  )
}

function DepartmentCascadeDialog({
  department,
  items,
  initialMode,
  pending,
  onClose,
  onDisable,
  onDelete,
}: {
  department: Department
  items: Department[]
  initialMode: 'disable' | 'delete'
  pending: boolean
  onClose: () => void
  onDisable: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  useDialogDismiss(onClose)
  const [mode, setMode] = useState(initialMode)
  const [typed, setTyped] = useState('')
  const [targetId, setTargetId] = useState('')
  const [approverId, setApproverId] = useState('')
  const [approverOpen, setApproverOpen] = useState(false)
  const [approverQuery, setApproverQuery] = useState('')
  const [pickedApprover, setPickedApprover] = useState<User | undefined>()
  const deferredApproverQuery = useDeferredValue(approverQuery.trim())
  const approverSearch = useQuery({
    queryKey: ['users', 'department-approver-search', deferredApproverQuery],
    queryFn: () =>
      usersApi.page({
        current: 1,
        size: 20,
        keyword: deferredApproverQuery || undefined,
        status: 1,
      }),
    enabled: approverOpen,
    staleTime: 30_000,
  })
  const blocked = useMemo(
    () => descendantIds(department.id, items),
    [department.id, items]
  )
  const childNodes = useMemo(
    () => items.filter((item) => item.parentId === department.id),
    [department.id, items]
  )
  const targets = useMemo(
    () =>
      items.filter(
        (item) => item.id !== department.id && !blocked.has(item.id)
      ),
    [blocked, department.id, items]
  )
  const members = department.members ?? 0
  const level = childNodes.length > 0 ? 3 : members > 0 ? 2 : 1
  const childNames = childNodes.map((item) => `「${item.name}」`).join('')
  const deleteBlocked = childNodes.length > 0
  const nameMatches = typed.trim() === department.name
  const canConfirm =
    !pending && (mode === 'disable' || (!deleteBlocked && nameMatches))
  const target = targets.find((item) => item.id === targetId)
  const approver =
    pickedApprover?.id === approverId ? pickedApprover : undefined
  const approverLabel = approver ? formatUser(approver) : ''
  const approverMatches = approverSearch.data?.records ?? []
  const managerName = department.manager
    ? `${department.manager.name} (${department.manager.code})`
    : ''

  function exportImpact() {
    downloadCsv(`${department.code || 'department'}-impact.csv`, [
      [t('departments.name'), department.name],
      [t('departments.code'), department.code],
      [t('departments.parentOf'), department.parent || t('common.dash')],
      [t('departments.statMembers'), String(members)],
      [t('departments.statChildren'), String(childNodes.length)],
      [
        t('departments.children'),
        childNodes.map((item) => item.name).join('; ') || t('common.dash'),
      ],
      [t('departments.statOpen'), t('common.dash')],
      [
        t('departments.modeLabel'),
        mode === 'delete'
          ? t('departments.modeDelete')
          : t('departments.modeDisable'),
      ],
      [t('departments.targetDept'), target?.name || t('common.dash')],
      [
        t('departments.approver'),
        approver ? formatUser(approver) : t('common.dash'),
      ],
      [t('departments.targetHint'), ''],
    ])
  }

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4'>
      <button
        type='button'
        className='absolute inset-0 bg-foreground/20 backdrop-blur-[2px] dark:bg-black/50'
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='dept-cascade-title'
        className='relative z-10 my-auto flex max-h-[90vh] w-full max-w-162.5 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl'
      >
        <div className='flex items-start justify-between gap-3 border-b border-border bg-muted/40 p-6'>
          <div className='flex min-w-0 items-start gap-3'>
            <div className='flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-600 dark:text-red-300'>
              <MaterialIcon name='crisis_alert' size={24} />
            </div>
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-2'>
                <h2
                  id='dept-cascade-title'
                  className='font-headline-md tracking-tight text-foreground'
                >
                  {t('departments.cascadeTitle')}
                </h2>
                <Badge
                  className={cn(
                    level === 3 &&
                      'bg-red-500/15 text-red-700 dark:text-red-300',
                    level === 2 &&
                      'bg-amber-500/15 text-amber-800 dark:text-amber-200',
                    level === 1 &&
                      'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  )}
                >
                  {level === 3
                    ? t('departments.cascadeLevel3')
                    : level === 2
                      ? t('departments.cascadeLevel2')
                      : t('departments.cascadeLevel1')}
                </Badge>
              </div>
              <p className='mt-0.5 font-body-sm text-muted-foreground'>
                {t('departments.cascadeSubtitle')}
              </p>
            </div>
          </div>
          <button
            type='button'
            className='rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground'
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='flex flex-col gap-4 overflow-y-auto px-6 pt-4'>
          <div className='flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-4'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <div className='flex min-w-0 items-center gap-2'>
                <MaterialIcon name='domain' size={20} />
                <span className='font-headline-sm text-foreground'>
                  {department.name}
                </span>
                <span className='rounded border border-border bg-background px-1.5 py-0.5 font-code-sm text-muted-foreground'>
                  {department.code}
                </span>
              </div>
              <span className='font-body-sm text-muted-foreground'>
                {t('departments.parentOf')}
                {'：'}
                <strong className='font-medium text-foreground'>
                  {department.parent || t('common.dash')}
                </strong>
              </span>
            </div>
            <div className='grid grid-cols-1 gap-2 sm:grid-cols-3'>
              <div className='flex flex-col rounded-md border border-border bg-background p-3'>
                <span className='font-label-sm text-muted-foreground'>
                  {t('departments.statMembers')}
                </span>
                <span className='mt-0.5 font-headline-sm text-foreground'>
                  {members}{' '}
                  <span className='font-body-sm font-normal text-muted-foreground'>
                    {t('departments.unitPeople')}
                  </span>
                </span>
              </div>
              <div className='flex flex-col rounded-md border border-border bg-background p-3'>
                <span
                  className={cn(
                    'font-label-sm',
                    childNodes.length > 0
                      ? 'text-status-destructive'
                      : 'text-muted-foreground'
                  )}
                >
                  {t('departments.statChildren')}
                </span>
                <span
                  className={cn(
                    'mt-0.5 font-headline-sm',
                    childNodes.length > 0 && 'text-status-destructive'
                  )}
                >
                  {childNodes.length}{' '}
                  <span className='font-body-sm font-normal text-muted-foreground'>
                    {t('departments.unitDepts')}
                  </span>
                </span>
              </div>
              <div className='flex flex-col rounded-md border border-border bg-background p-3'>
                <span className='font-label-sm text-muted-foreground'>
                  {t('departments.statOpen')}
                </span>
                <span className='mt-0.5 font-headline-sm text-muted-foreground'>
                  {t('common.dash')}
                </span>
              </div>
            </div>
          </div>

          <div className='flex flex-col gap-2'>
            <span className='font-label-sm font-medium tracking-wider text-muted-foreground uppercase'>
              {t('departments.diagnosisTitle', { count: 3 })}
            </span>
            <div
              className={cn(
                'flex items-start gap-3 rounded-lg border p-3',
                childNodes.length > 0
                  ? 'border-red-500/30 bg-red-500/10'
                  : 'border-emerald-500/30 bg-emerald-500/10'
              )}
            >
              <MaterialIcon
                name={childNodes.length > 0 ? 'cancel' : 'check_circle'}
                size={18}
                className={cn(
                  'mt-0.5',
                  childNodes.length > 0
                    ? 'text-red-600 dark:text-red-300'
                    : 'text-emerald-700 dark:text-emerald-300'
                )}
              />
              <div className='min-w-0 flex-1'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <span
                    className={cn(
                      'font-medium',
                      childNodes.length > 0
                        ? 'text-red-700 dark:text-red-300'
                        : 'text-foreground'
                    )}
                  >
                    {childNodes.length > 0
                      ? t('departments.diagChildrenBlock', {
                          count: childNodes.length,
                        })
                      : t('departments.diagChildrenClear')}
                  </span>
                  {childNodes.length > 0 ? (
                    <span className='rounded bg-red-500/15 px-1.5 py-0.5 font-label-sm text-red-700 dark:text-red-300'>
                      {t('departments.diagChildrenBlockTag')}
                    </span>
                  ) : null}
                </div>
                <p className='mt-0.5 font-body-sm text-muted-foreground'>
                  {childNodes.length > 0
                    ? t('departments.diagChildrenBlockBody', {
                        names: childNames,
                      })
                    : t('departments.diagChildrenClearBody')}
                </p>
              </div>
            </div>
            <div
              className={cn(
                'flex items-start gap-3 rounded-lg border p-3',
                members > 0
                  ? 'border-amber-500/30 bg-amber-500/10'
                  : 'border-border bg-muted/40'
              )}
            >
              <MaterialIcon
                name={members > 0 ? 'warning' : 'check_circle'}
                size={18}
                className={cn(
                  'mt-0.5',
                  members > 0
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-emerald-700 dark:text-emerald-300'
                )}
              />
              <div>
                <span className='font-medium text-foreground'>
                  {members > 0
                    ? t('departments.diagMembersWarn', { count: members })
                    : t('departments.diagMembersClear')}
                </span>
                <p className='mt-0.5 font-body-sm text-muted-foreground'>
                  {members > 0
                    ? t('departments.diagMembersWarnBody')
                    : t('departments.diagMembersClearBody')}
                </p>
              </div>
            </div>
            <div className='flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3'>
              <MaterialIcon
                name='swap_horiz'
                size={18}
                className='mt-0.5 text-primary'
              />
              <div>
                <span className='font-medium text-foreground'>
                  {t('departments.diagOpenTitle')}
                </span>
                <p className='mt-0.5 font-body-sm text-muted-foreground'>
                  {managerName
                    ? t('departments.diagOpenManager', { name: managerName })
                    : t('departments.diagOpenBody')}
                </p>
              </div>
            </div>
          </div>

          <div className='flex flex-col gap-3'>
            <div className='flex flex-col gap-2'>
              <Label className='font-label-sm'>
                {t('departments.modeLabel')}
              </Label>
              <div className='grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1'>
                <button
                  type='button'
                  className={cn(
                    'flex items-center justify-center gap-1 rounded px-2 py-1.5 text-sm font-medium',
                    mode === 'disable'
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  onClick={() => setMode('disable')}
                >
                  <MaterialIcon
                    name='pause_circle'
                    size={16}
                    className='text-amber-700 dark:text-amber-300'
                  />
                  {t('departments.modeDisable')}
                </button>
                <button
                  type='button'
                  className={cn(
                    'flex items-center justify-center gap-1 rounded px-2 py-1.5 text-sm font-medium',
                    mode === 'delete'
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  onClick={() => setMode('delete')}
                >
                  <MaterialIcon name='delete_forever' size={16} />
                  {t('departments.modeDelete')}
                </button>
              </div>
            </div>

            <div className='grid grid-cols-1 gap-3 md:grid-cols-2'>
              <div className='flex flex-col gap-2'>
                <Label className='flex items-center gap-1 font-label-sm'>
                  <span>{t('departments.targetDept')}</span>
                  <RequiredMark />
                </Label>
                <Select
                  value={targetId || '__unset__'}
                  onValueChange={(value) =>
                    setTargetId(value === '__unset__' ? '' : value)
                  }
                >
                  <SelectTrigger className='h-9 w-full border-input bg-transparent shadow-none'>
                    <SelectValue
                      placeholder={t('departments.targetPlaceholder')}
                    />
                  </SelectTrigger>
                  <SelectContent position='popper'>
                    <SelectGroup>
                      <SelectItem value='__unset__'>
                        {targets.length
                          ? t('departments.targetPlaceholder')
                          : t('departments.targetEmpty')}
                      </SelectItem>
                      {targets.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name} ({item.code})
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <div className='flex flex-col gap-2'>
                <Label className='flex items-center gap-1 font-label-sm'>
                  <span>{t('departments.approver')}</span>
                  <RequiredMark />
                </Label>
                <div className='relative'>
                  <MaterialIcon
                    name='search'
                    size={18}
                    className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground'
                  />
                  <Input
                    value={approverOpen ? approverQuery : approverLabel}
                    placeholder={t('departments.approverPlaceholder')}
                    className='h-9 border-input bg-transparent pr-8 pl-8 shadow-none'
                    onFocus={() => {
                      setApproverOpen(true)
                      setApproverQuery('')
                    }}
                    onBlur={() => setApproverOpen(false)}
                    onChange={(event) => {
                      setApproverQuery(event.target.value)
                      setApproverOpen(true)
                    }}
                  />
                  {approverId && !approverOpen ? (
                    <button
                      type='button'
                      className='absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground'
                      aria-label={t('departments.clearManager')}
                      onClick={() => {
                        setApproverId('')
                        setPickedApprover(undefined)
                      }}
                    >
                      <MaterialIcon name='close' size={16} />
                    </button>
                  ) : null}
                  {approverOpen ? (
                    <div className='absolute z-20 mt-1 max-h-40 w-full overflow-y-auto rounded-lg border border-border bg-popover text-popover-foreground shadow-md'>
                      {approverSearch.isPending ? (
                        <p className='px-3 py-2 font-body-sm text-muted-foreground'>
                          {t('common.loading')}
                        </p>
                      ) : approverMatches.length === 0 ? (
                        <p className='px-3 py-2 font-body-sm text-muted-foreground'>
                          {t('departments.approverNone')}
                        </p>
                      ) : (
                        approverMatches.map((user) => (
                          <button
                            key={user.id}
                            type='button'
                            className='flex w-full px-3 py-2 text-left hover:bg-muted'
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              setApproverId(user.id)
                              setPickedApprover(user)
                              setApproverOpen(false)
                              setApproverQuery('')
                            }}
                          >
                            <UserIdentity
                              size='sm'
                              user={toUserIdentity(user)}
                              emptyMeta={t('common.dash')}
                            />
                          </button>
                        ))
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            <p className='font-label-sm text-muted-foreground'>
              {t('departments.targetHint')}
            </p>

            {mode === 'delete' ? (
              <div className='flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <Label className='font-label-sm'>
                    {t('departments.confirmType', { name: department.name })}
                  </Label>
                  <span className='font-label-sm font-medium text-red-700 dark:text-red-300'>
                    {t('departments.confirmTypeTag')}
                  </span>
                </div>
                <Input
                  value={typed}
                  placeholder={t('departments.confirmPlaceholder', {
                    name: department.name,
                  })}
                  className='h-9 border-input bg-transparent shadow-none focus-visible:border-red-500 focus-visible:ring-red-500/30'
                  onChange={(event) => setTyped(event.target.value)}
                />
                {deleteBlocked ? (
                  <p className='font-label-sm text-red-700 dark:text-red-300'>
                    {t('departments.deleteBlocked')}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className='flex items-center gap-2 pb-2 font-label-sm text-muted-foreground'>
            <MaterialIcon name='verified_user' size={14} />
            <span>{t('departments.auditNote')}</span>
          </div>
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/50 p-4'>
          <Button variant='ghost' onClick={onClose}>
            {t('departments.cancelAction')}
          </Button>
          <div className='flex flex-wrap items-center gap-2'>
            <Button
              variant='outline'
              leftIcon={<MaterialIcon name='file_download' size={16} />}
              onClick={exportImpact}
            >
              {t('departments.exportImpact')}
            </Button>
            <Button
              variant='destructive'
              isLoading={pending}
              disabled={!canConfirm}
              leftIcon={<MaterialIcon name='verified' size={18} />}
              onClick={() => (mode === 'delete' ? onDelete() : onDisable())}
            >
              {mode === 'delete'
                ? t('departments.confirmDeleteAction')
                : t('departments.confirmDisable')}
            </Button>
          </div>
        </div>

        <div className='mx-6 mt-1 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 p-3'>
          <div className='flex min-w-0 items-center gap-2'>
            <MaterialIcon
              name='lock'
              size={18}
              className='text-amber-700 dark:text-amber-300'
            />
            <span className='font-body-sm text-muted-foreground'>
              {t('departments.protectedNote')}
            </span>
          </div>
          <Link
            to='/system/roles'
            className='inline-flex items-center font-label-sm text-secondary hover:underline'
            onClick={onClose}
          >
            {t('departments.protectedLink')}
            <MaterialIcon name='arrow_forward' size={14} />
          </Link>
        </div>
      </div>
    </div>
  )
}
