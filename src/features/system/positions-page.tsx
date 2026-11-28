import { useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Department, Position } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { departmentsApi, positionsApi } from '@/api/system'
import { SEED_DEPARTMENTS, SEED_POSITIONS } from '@/lib/demo-seed'
import { withSeed } from '@/lib/seeded-list'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { DemoMark } from '@/components/business/demo-mark'
import { PositionAssignDialog } from '@/features/system/position-assign-dialog'
import { PositionAuditDrawer } from '@/features/system/position-audit-drawer'
import { PositionDeleteDialog } from '@/features/system/position-delete-dialog'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { Forbidden, PageStatus } from '@/components/business/page-state'

type ScopeFilter = 'all' | 'global' | 'department'
type StatusFilter = 'all' | 'enabled' | 'disabled'
type BatchKind = 'enable' | 'disable' | 'delete'
type TableColumn =
  | 'code'
  | 'department'
  | 'members'
  | 'grade'
  | 'sort'
  | 'status'
  | 'created'

const TABLE_COLUMNS: TableColumn[] = [
  'code',
  'department',
  'members',
  'grade',
  'sort',
  'status',
  'created',
]
const GRADE_PATTERN = /^[PMOS][1-9]$/
const GRADES = ['P', 'M', 'O', 'S'].flatMap((prefix) =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${prefix}${n}`)
)
const FIELD =
  'h-9 w-full rounded-lg border-transparent bg-surface-container-low shadow-none focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-secondary/40'

const COLUMN_LABEL: Record<TableColumn, string> = {
  code: 'positions.colCode',
  department: 'positions.colDept',
  members: 'positions.colMembers',
  grade: 'positions.colGrade',
  sort: 'positions.colSort',
  status: 'positions.colStatus',
  created: 'positions.colCreated',
}

export function PositionsPage() {
  const { t } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['positions'],
    queryFn: positionsApi.list,
  })
  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: departmentsApi.list,
  })
  const [editing, setEditing] = useState<Position | 'new'>()
  const [removing, setRemoving] = useState<Position>()
  const [assigning, setAssigning] = useState<Position>()
  const [auditing, setAuditing] = useState<Position>()
  const [scope, setScope] = useState<ScopeFilter>('all')
  const [keyword, setKeyword] = useState('')
  const [appliedKeyword, setAppliedKeyword] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [appliedDepartmentId, setAppliedDepartmentId] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [appliedStatus, setAppliedStatus] = useState<StatusFilter>('all')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [batchKind, setBatchKind] = useState<BatchKind | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [jump, setJump] = useState('1')
  const [compact, setCompact] = useState(false)
  const [hiddenColumns, setHiddenColumns] = useState<TableColumn[]>([])
  const positionsSeeded = withSeed(query.data, SEED_POSITIONS, {
    error: query.error,
    pending: query.isPending,
  })
  const departmentsSeeded = withSeed(departments.data, SEED_DEPARTMENTS, {
    error: departments.error,
    pending: departments.isPending,
  })
  const items = positionsSeeded.items
  const visible = items.filter((item) => {
    if (scope === 'global' && item.scope !== 'global') return false
    if (scope === 'department' && item.scope === 'global') return false
    if (appliedDepartmentId === '__global__' && item.scope !== 'global') {
      return false
    }
    if (
      appliedDepartmentId &&
      appliedDepartmentId !== '__global__' &&
      item.departmentId !== appliedDepartmentId
    ) {
      return false
    }
    if (appliedStatus === 'enabled' && !item.enabled) return false
    if (appliedStatus === 'disabled' && item.enabled) return false
    if (appliedKeyword) {
      const haystack = `${item.name} ${item.code}`.toLowerCase()
      if (!haystack.includes(appliedKeyword.toLowerCase())) return false
    }
    return true
  })
  const globalCount = items.filter((item) => item.scope === 'global').length
  const departmentCount = items.length - globalCount
  const memberTotal = items.reduce((sum, item) => sum + (item.members ?? 0), 0)
  const centerCount = new Set(
    items
      .filter((item) => item.scope !== 'global')
      .map((item) => item.departmentId || item.department)
      .filter(Boolean)
  ).size
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize) || 1)
  const safePage = Math.min(page, pageCount)
  const pageRows = visible.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  )
  const rangeFrom = visible.length === 0 ? 0 : (safePage - 1) * pageSize + 1
  const rangeTo = Math.min(safePage * pageSize, visible.length)
  const pageIds = pageRows.map((item) => item.id)
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id))
  const somePageSelected = pageIds.some((id) => selectedIds.includes(id))
  const shownColumns = TABLE_COLUMNS.filter(
    (column) => !hiddenColumns.includes(column)
  )
  const departmentChoices = departmentOptions(departmentsSeeded.items)

  useEffect(() => {
    setJump(String(safePage))
  }, [safePage])

  function runQuery() {
    setAppliedKeyword(keyword.trim())
    setAppliedDepartmentId(departmentId)
    setAppliedStatus(status)
    setPage(1)
  }

  function resetFilters() {
    setScope('all')
    setKeyword('')
    setAppliedKeyword('')
    setDepartmentId('')
    setAppliedDepartmentId('')
    setStatus('all')
    setAppliedStatus('all')
    setPage(1)
  }

  function goTo(next: number) {
    if (!Number.isFinite(next)) {
      setJump(String(safePage))
      return
    }
    const clamped = Math.min(pageCount, Math.max(1, Math.trunc(next)))
    setPage(clamped)
    setJump(String(clamped))
  }

  function togglePage(checked: boolean) {
    setSelectedIds((current) =>
      checked
        ? [...new Set([...current, ...pageIds])]
        : current.filter((id) => !pageIds.includes(id))
    )
  }

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['positions'] })
  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      positionsApi.setEnabled(id, enabled),
    onSuccess: () => void invalidate(),
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  const remove = useMutation({
    mutationFn: (position: Position) => positionsApi.remove(position.id),
    onSuccess: (_data, position) => {
      setRemoving(undefined)
      toast.success(t('positions.removed', { name: position.name }))
      void invalidate()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  const exportPositions = useMutation({
    mutationFn: () => positionsApi.exportCsv(),
    onSuccess: () => toast.success(t('common.success')),
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  const selectedReal = selectedIds.filter((id) => /^\d+$/.test(id))
  const batchStatus = useMutation({
    mutationFn: (enabled: boolean) =>
      positionsApi.batchStatus(selectedReal, enabled),
    onSuccess: () => {
      setBatchKind(null)
      setSelectedIds([])
      toast.success(t('common.success'))
      void invalidate()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  const batchRemove = useMutation({
    mutationFn: () => Promise.all(selectedReal.map((id) => positionsApi.remove(id))),
    onSuccess: () => {
      setBatchKind(null)
      setSelectedIds([])
      toast.success(t('common.success'))
      void invalidate()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  function askBatch(kind: BatchKind) {
    if (selectedReal.length === 0) {
      toast.error(
        selectedIds.length > 0
          ? t('positions.batchSeed')
          : t('positions.batchEmpty')
      )
      return
    }
    setBatchKind(kind)
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      toast.success(t('positions.copied', { code }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('common.error'))
    }
  }

  if (authPending) return <PageStatus loading />
  if (!canOpen('/system/positions')) return <Forbidden />

  const pendingStats = query.isPending && !positionsSeeded.seeded
  const cellY = compact ? 'py-2' : 'py-3'

  return (
    <div className='flex flex-col gap-4'>
      <div className='flex flex-col justify-between gap-4 md:flex-row md:items-center'>
        <div className='flex min-w-0 flex-col gap-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <h1 className='font-headline-lg tracking-tight text-foreground-light'>
              {t('positions.title')}
            </h1>
            <span className='rounded bg-surface-container-high/60 px-2 py-0.5 font-code-sm text-foreground-muted-light'>
              {t('positions.badge')}
            </span>
          </div>
          <p className='max-w-3xl font-body-md text-foreground-muted-light'>
            {t('positions.subtitle')}
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-2 self-start md:self-auto'>
          <Button
            variant='secondary'
            isLoading={exportPositions.isPending}
            leftIcon={<MaterialIcon name='download' size={18} />}
            onClick={() => exportPositions.mutate()}
          >
            {t('positions.export')}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              className={buttonVariants({ variant: 'secondary' })}
            >
              <MaterialIcon name='tune' size={18} />
              {t('positions.batch')}
              <MaterialIcon name='expand_more' size={16} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-44'>
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => askBatch('enable')}>
                  <MaterialIcon
                    name='check_circle'
                    size={16}
                    className='text-status-success'
                  />
                  {t('positions.batchEnable')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => askBatch('disable')}>
                  <MaterialIcon
                    name='pause_circle'
                    size={16}
                    className='text-status-warning'
                  />
                  {t('positions.batchDisable')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant='destructive'
                  onClick={() => askBatch('delete')}
                >
                  <MaterialIcon name='delete' size={16} />
                  {t('positions.batchDelete')}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            leftIcon={<MaterialIcon name='add' size={18} />}
            onClick={() => setEditing('new')}
          >
            {t('positions.create')}
          </Button>
        </div>
      </div>

      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <MetricCard
          label={t('positions.total')}
          value={pendingStats ? '—' : items.length}
          unit={t('positions.totalUnit')}
          icon='badge'
          iconClass='bg-secondary-fixed/50 text-secondary'
        />
        <MetricCard
          label={t('positions.globalPool')}
          value={globalCount}
          unit={t('positions.globalUnit')}
          icon='public'
          valueClass='text-secondary'
          iconClass='bg-surface-container-high text-on-secondary-fixed'
        />
        <MetricCard
          label={t('positions.deptOnly')}
          value={departmentCount}
          unit={t('positions.deptUnit', { count: centerCount })}
          icon='account_tree'
          iconClass='bg-surface-container-low text-on-surface-variant'
        />
        <MetricCard
          label={t('positions.activeMembers')}
          value={memberTotal}
          unit={t('positions.membersUnit')}
          icon='groups'
          valueClass='text-status-success'
          iconClass='bg-status-success-bg-light text-status-success'
        />
      </div>

      {positionsSeeded.seeded ? (
        <div className='flex flex-wrap items-center gap-2 font-body-sm text-foreground-muted-light'>
          <DemoMark />
          <span>{t('positions.demoList')}</span>
        </div>
      ) : null}

      <div className='rounded-xl bg-surface-container-lowest p-4 shadow-sm'>
        <div className='mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-low pb-4'>
          <div className='inline-flex flex-wrap gap-1 rounded-lg bg-surface-container-low p-1'>
            {(
              [
                ['all', t('positions.filterAll'), items.length],
                ['global', t('positions.filterGlobal'), globalCount],
                ['department', t('positions.filterDept'), departmentCount],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type='button'
                onClick={() => {
                  setScope(id)
                  setPage(1)
                }}
                className={cn(
                  'inline-flex items-center rounded-md px-3 py-1 font-body-sm font-medium transition-colors',
                  scope === id
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                    : 'text-foreground-muted-light hover:text-on-surface'
                )}
              >
                {label}
                <span className='ml-1 rounded-full bg-surface-container px-1.5 font-label-sm font-normal text-foreground-muted-light'>
                  {count}
                </span>
              </button>
            ))}
          </div>
          <div className='flex items-center gap-1 text-foreground-muted-light'>
            <Button
              variant='ghost'
              size='icon'
              title={t('positions.refresh')}
              aria-label={t('positions.refresh')}
              onClick={() => void query.refetch()}
            >
              <MaterialIcon name='refresh' size={20} />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                className={buttonVariants({ variant: 'ghost', size: 'icon' })}
                title={t('positions.columns')}
                aria-label={t('positions.columns')}
              >
                <MaterialIcon name='view_column' size={20} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end'>
                <DropdownMenuGroup>
                  {TABLE_COLUMNS.map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column}
                      checked={!hiddenColumns.includes(column)}
                      onCheckedChange={(value) =>
                        setHiddenColumns((current) =>
                          value === true
                            ? current.filter((item) => item !== column)
                            : [...current, column]
                        )
                      }
                      onSelect={(event) => event.preventDefault()}
                    >
                      {t(COLUMN_LABEL[column])}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant='ghost'
              size='icon'
              title={t('positions.density')}
              aria-label={t('positions.density')}
              onClick={() => setCompact((current) => !current)}
            >
              <MaterialIcon
                name={compact ? 'density_small' : 'density_medium'}
                size={20}
              />
            </Button>
          </div>
        </div>
        <div className='flex flex-wrap items-end gap-2'>
          <div className='flex w-[200px] shrink-0 flex-col gap-1.5'>
            <Label className='font-label-sm text-foreground-muted-light'>
              {t('positions.searchLabel')}
            </Label>
            <div className='relative'>
              <MaterialIcon
                name='search'
                size={18}
                className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
              />
              <Input
                className={cn(FIELD, 'w-full pl-9')}
                value={keyword}
                placeholder={t('positions.searchPlaceholder')}
                onChange={(event) => setKeyword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') runQuery()
                }}
              />
            </div>
          </div>
          <div className='flex w-[200px] shrink-0 flex-col gap-1.5'>
            <Label className='font-label-sm text-foreground-muted-light'>
              {t('positions.filterDeptLabel')}
            </Label>
            <Select
              value={departmentId || '__all__'}
              onValueChange={(value) =>
                setDepartmentId(!value || value === '__all__' ? '' : value)
              }
            >
              <SelectTrigger className={cn(FIELD, 'w-full')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value='__all__'>
                    {t('positions.deptAll')}
                  </SelectItem>
                  <SelectItem value='__global__'>
                    {t('positions.deptGlobal')}
                  </SelectItem>
                  {departmentChoices.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className='flex w-[200px] shrink-0 flex-col gap-1.5'>
            <Label className='font-label-sm text-foreground-muted-light'>
              {t('positions.statusLabel')}
            </Label>
            <Select
              value={status}
              onValueChange={(value) => setStatus(value as StatusFilter)}
            >
              <SelectTrigger className={cn(FIELD, 'w-full')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value='all'>
                    {t('positions.statusAll')}
                  </SelectItem>
                  <SelectItem value='enabled'>
                    {t('positions.statusEnabled')}
                  </SelectItem>
                  <SelectItem value='disabled'>
                    {t('positions.statusDisabled')}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className='flex items-end gap-2'>
            <Button
              className='h-9'
              leftIcon={<MaterialIcon name='filter_alt' size={16} />}
              onClick={runQuery}
            >
              {t('positions.query')}
            </Button>
            <Button variant='outline' className='h-9' onClick={resetFilters}>
              {t('positions.reset')}
            </Button>
          </div>
        </div>
      </div>

      <PageStatus
        loading={query.isPending && !positionsSeeded.seeded}
        error={Boolean(query.error) && !positionsSeeded.seeded}
        onRetry={() => void query.refetch()}
      >
        <div className='flex flex-col overflow-hidden rounded-xl bg-surface-container-lowest shadow-sm'>
          <div className='flex flex-wrap items-center justify-between gap-2 bg-surface-container-low/60 px-4 py-2.5 font-body-sm'>
            <div className='flex items-center gap-2 text-foreground-muted-light'>
              <MaterialIcon name='info' size={18} className='text-secondary' />
              <CountText
                text={t('positions.selected')}
                count={selectedIds.length}
              />
            </div>
            <div className='flex items-center gap-3'>
              <button
                type='button'
                className='font-label-md text-secondary hover:underline disabled:opacity-50'
                disabled={pageIds.length === 0}
                onClick={() => togglePage(true)}
              >
                {t('positions.selectPage', { count: pageRows.length })}
              </button>
              <span className='text-outline-variant'>|</span>
              <button
                type='button'
                className='font-label-sm text-foreground-muted-light hover:text-on-surface'
                onClick={() => setSelectedIds([])}
              >
                {t('positions.clearSelection')}
              </button>
            </div>
          </div>
          <div className='w-full overflow-x-auto'>
            <table className='w-full min-w-[1040px] border-collapse text-left'>
              <thead>
                <tr className='h-10 border-b border-surface-container bg-surface-container-low font-label-sm text-foreground-muted-light'>
                  <th className='w-12 px-4 text-center'>
                    <Checkbox
                      checked={
                        allPageSelected
                          ? true
                          : somePageSelected
                            ? 'indeterminate'
                            : false
                      }
                      disabled={pageIds.length === 0}
                      onCheckedChange={(value) => togglePage(value === true)}
                    />
                  </th>
                  <th className='px-4 py-2 font-medium'>
                    {t('positions.colName')}
                  </th>
                  {shownColumns.includes('code') ? (
                    <th className='px-4 py-2 font-medium'>
                      {t('positions.colCode')}
                    </th>
                  ) : null}
                  {shownColumns.includes('department') ? (
                    <th className='px-4 py-2 font-medium'>
                      {t('positions.colDept')}
                    </th>
                  ) : null}
                  {shownColumns.includes('members') ? (
                    <th className='px-4 py-2 text-center font-medium'>
                      {t('positions.colMembers')}
                    </th>
                  ) : null}
                  {shownColumns.includes('grade') ? (
                    <th className='px-4 py-2 font-medium'>
                      {t('positions.colGrade')}
                    </th>
                  ) : null}
                  {shownColumns.includes('sort') ? (
                    <th className='px-4 py-2 text-center font-medium'>
                      {t('positions.colSort')}
                    </th>
                  ) : null}
                  {shownColumns.includes('status') ? (
                    <th className='px-4 py-2 font-medium'>
                      {t('positions.colStatus')}
                    </th>
                  ) : null}
                  {shownColumns.includes('created') ? (
                    <th className='px-4 py-2 font-medium'>
                      {t('positions.colCreated')}
                    </th>
                  ) : null}
                  <th className='px-4 py-2 pr-6 text-right font-medium'>
                    {t('positions.colActions')}
                  </th>
                </tr>
              </thead>
              <tbody className='font-body-sm text-on-surface'>
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={3 + shownColumns.length}>
                      <EmptyPanel
                        dense
                        title={t('common.empty')}
                        description={t('common.noResult')}
                      />
                    </td>
                  </tr>
                ) : null}
                {pageRows.map((item) => {
                  const global = item.scope === 'global'
                  return (
                    <tr
                      key={item.id}
                      className={cn(
                        'group border-b border-surface-container-low transition-colors last:border-0 hover:bg-surface-container-low/40',
                        !item.enabled && 'opacity-85'
                      )}
                    >
                      <td className='px-4 text-center'>
                        <Checkbox
                          checked={selectedIds.includes(item.id)}
                          onCheckedChange={(value) => {
                            const checked = value === true
                            setSelectedIds((current) =>
                              checked
                                ? [...current, item.id]
                                : current.filter((id) => id !== item.id)
                            )
                          }}
                        />
                      </td>
                      <td className={cn('px-4', cellY)}>
                        <div className='flex flex-wrap items-center gap-2'>
                          <span
                            className={cn(
                              'font-body-md-medium text-on-surface',
                              !item.enabled &&
                                'text-foreground-muted-light line-through'
                            )}
                          >
                            {item.name}
                          </span>
                          <Badge
                            className={cn(
                              'gap-0.5 rounded-full font-label-sm font-normal',
                              global
                                ? 'bg-secondary-fixed text-on-secondary-fixed'
                                : 'bg-surface-container text-foreground-muted-light'
                            )}
                          >
                            <MaterialIcon
                              name={global ? 'public' : 'domain'}
                              size={13}
                            />
                            {global
                              ? t('positions.scopeGlobalBadge')
                              : t('positions.scopeDeptBadge')}
                          </Badge>
                        </div>
                      </td>
                      {shownColumns.includes('code') ? (
                        <td className={cn('px-4', cellY)}>
                          <div className='flex items-center gap-1.5 font-code-sm text-foreground-muted-light group-hover:text-on-surface'>
                            <span>{item.code}</span>
                            <button
                              type='button'
                              className='opacity-0 transition-opacity group-hover:opacity-100 hover:text-secondary'
                              title={t('positions.copyCode')}
                              aria-label={t('positions.copyCode')}
                              onClick={() => void copyCode(item.code)}
                            >
                              <MaterialIcon name='content_copy' size={15} />
                            </button>
                          </div>
                        </td>
                      ) : null}
                      {shownColumns.includes('department') ? (
                        <td className={cn('px-4', cellY)}>
                          {global ? (
                            <span className='inline-flex rounded bg-surface-container px-2 py-0.5 font-label-sm text-foreground-muted-light'>
                              {t('positions.deptUnlimited')}
                            </span>
                          ) : (
                            <span
                              className={cn(
                                'font-body-sm',
                                item.enabled
                                  ? 'text-on-surface'
                                  : 'text-foreground-muted-light'
                              )}
                            >
                              {departmentLabel(
                                item,
                                departmentsSeeded.items
                              ) || t('common.dash')}
                            </span>
                          )}
                        </td>
                      ) : null}
                      {shownColumns.includes('members') ? (
                        <td className={cn('px-4 text-center', cellY)}>
                          {item.members > 0 ? (
                            <button
                              type='button'
                              className='inline-flex items-center gap-1 font-body-md-medium text-secondary hover:underline'
                              onClick={() => setAssigning(item)}
                            >
                              {t('positions.memberCount', {
                                count: item.members,
                              })}
                              <MaterialIcon name='arrow_outward' size={14} />
                            </button>
                          ) : (
                            <span className='font-body-md-medium text-foreground-muted-light'>
                              {t('positions.memberCount', { count: 0 })}
                            </span>
                          )}
                        </td>
                      ) : null}
                      {shownColumns.includes('grade') ? (
                        <td
                          className={cn(
                            'px-4 font-body-sm text-foreground-muted-light',
                            cellY
                          )}
                        >
                          {gradeText(item.grade, t)}
                        </td>
                      ) : null}
                      {shownColumns.includes('sort') ? (
                        <td
                          className={cn(
                            'px-4 text-center font-code-sm text-foreground-muted-light',
                            cellY
                          )}
                        >
                          {item.sortOrder}
                        </td>
                      ) : null}
                      {shownColumns.includes('status') ? (
                        <td className={cn('px-4', cellY)}>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-label-sm',
                              item.enabled
                                ? 'bg-status-success-bg-light text-status-success'
                                : 'bg-surface-container text-foreground-muted-light'
                            )}
                          >
                            <span
                              className={cn(
                                'size-1.5 rounded-full',
                                item.enabled
                                  ? 'bg-status-success'
                                  : 'bg-foreground-muted-light'
                              )}
                            />
                            {item.enabled
                              ? t('positions.statusEnabled')
                              : t('positions.statusDisabled')}
                          </span>
                        </td>
                      ) : null}
                      {shownColumns.includes('created') ? (
                        <td
                          className={cn(
                            'px-4 font-code-sm text-foreground-muted-light',
                            cellY
                          )}
                        >
                          {formatStamp(item.createdAt)}
                        </td>
                      ) : null}
                      <td className={cn('px-4 pr-6 text-right', cellY)}>
                        <div className='inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1'>
                          <Button
                            variant='link'
                            size='sm'
                            className='h-auto px-0 font-body-md-medium'
                            onClick={() => setEditing(item)}
                          >
                            {t('common.edit')}
                          </Button>
                          {item.enabled ? (
                            <Button
                              variant='link'
                              size='sm'
                              className='h-auto px-0 font-body-md-medium'
                              onClick={() => setAssigning(item)}
                            >
                              {t('positions.assignUsers')}
                            </Button>
                          ) : (
                            <Button
                              variant='link'
                              size='sm'
                              className='h-auto px-0 font-body-md-medium text-status-success'
                              onClick={() =>
                                toggle.mutate({ id: item.id, enabled: true })
                              }
                            >
                              {t('positions.enable')}
                            </Button>
                          )}
                          <Button
                            variant='link'
                            size='sm'
                            className='h-auto px-0 font-body-md-medium'
                            onClick={() => setAuditing(item)}
                          >
                            {t('positions.audit.open')}
                          </Button>
                          <Button
                            variant='link'
                            size='sm'
                            className='h-auto px-0 font-body-md-medium text-status-destructive'
                            onClick={() => setRemoving(item)}
                          >
                            {t('common.delete')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className='flex flex-wrap items-center justify-between gap-2 border-t border-surface-container-low bg-surface-container-lowest px-4 py-3 font-body-sm'>
            <div className='flex flex-wrap items-center gap-2 text-foreground-muted-light'>
              <CountText
                text={t('positions.pagerTotal')}
                count={visible.length}
              />
              <span className='text-outline-variant'>·</span>
              <span>
                {t('positions.pagerRange', {
                  from: rangeFrom,
                  to: rangeTo,
                })}
              </span>
            </div>
            <div className='flex flex-wrap items-center gap-2'>
              <div className='flex items-center gap-1 text-foreground-muted-light'>
                <span>{t('positions.perPage')}</span>
                <Select
                  value={String(pageSize)}
                  onValueChange={(value) => {
                    setPageSize(Number(value))
                    setPage(1)
                  }}
                >
                  <SelectTrigger className='h-8 w-[108px] border-transparent bg-surface-container-low shadow-none'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {[10, 20, 50].map((size) => (
                        <SelectItem key={size} value={String(size)}>
                          {t('positions.pageSize', { size })}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <div className='inline-flex items-center gap-1'>
                <button
                  type='button'
                  className='flex size-8 items-center justify-center rounded-md bg-surface-container-low/50 text-foreground-muted-light disabled:cursor-not-allowed disabled:opacity-50'
                  disabled={safePage <= 1}
                  onClick={() => goTo(safePage - 1)}
                >
                  <MaterialIcon name='chevron_left' size={18} />
                </button>
                {pageNumbers(safePage, pageCount).map((item) => (
                  <button
                    key={item}
                    type='button'
                    className={cn(
                      'flex size-8 items-center justify-center rounded-md font-body-md-medium',
                      item === safePage
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-on-surface hover:bg-surface-container-low'
                    )}
                    onClick={() => goTo(item)}
                  >
                    {item}
                  </button>
                ))}
                <button
                  type='button'
                  className='flex size-8 items-center justify-center rounded-md text-foreground-muted-light hover:bg-surface-container-low hover:text-on-surface disabled:cursor-not-allowed disabled:opacity-50'
                  disabled={safePage >= pageCount}
                  onClick={() => goTo(safePage + 1)}
                >
                  <MaterialIcon name='chevron_right' size={18} />
                </button>
              </div>
              <form
                className='flex items-center gap-1 pl-2 text-foreground-muted-light'
                onSubmit={(event) => {
                  event.preventDefault()
                  goTo(Number(jump))
                }}
              >
                <span>{t('positions.goto')}</span>
                <input
                  type='number'
                  min={1}
                  max={pageCount}
                  value={jump}
                  aria-label={t('positions.goto')}
                  className='h-8 w-12 rounded-md bg-surface-container-low text-center font-body-sm text-on-surface outline-none'
                  onChange={(event) => setJump(event.target.value)}
                  onBlur={() => goTo(Number(jump))}
                />
                <span>{t('positions.page')}</span>
              </form>
            </div>
          </div>
        </div>
      </PageStatus>

      {editing ? (
        <PositionForm
          existing={editing === 'new' ? undefined : editing}
          departments={departmentsSeeded.items}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined)
            toast.success(t('positions.saved'))
            void invalidate()
          }}
        />
      ) : null}
      {assigning ? (
        <PositionAssignDialog
          position={assigning}
          onClose={() => setAssigning(undefined)}
          onSaved={() => {
            setAssigning(undefined)
            toast.success(t('positions.assignSaved'))
            void invalidate()
          }}
        />
      ) : null}
      {auditing ? (
        <PositionAuditDrawer
          position={auditing}
          onClose={() => setAuditing(undefined)}
        />
      ) : null}
      <ActionDialog
        open={batchKind !== null}
        title={
          batchKind === 'delete'
            ? t('positions.confirmDeleteTitle')
            : batchKind === 'disable'
              ? t('positions.batchDisable')
              : t('positions.batchEnable')
        }
        description={
          batchKind === 'delete'
            ? t('positions.batchDeleteConfirm', { count: selectedReal.length })
            : t('positions.batchConfirm', { count: selectedReal.length })
        }
        confirmLabel={
          batchKind === 'delete'
            ? t('positions.confirmRemove')
            : t('common.confirm')
        }
        destructive={batchKind === 'disable' || batchKind === 'delete'}
        icon={
          batchKind === 'delete'
            ? 'warning'
            : batchKind === 'disable'
              ? 'pause_circle'
              : 'check_circle'
        }
        pending={batchStatus.isPending || batchRemove.isPending}
        onClose={() => setBatchKind(null)}
        onConfirm={() => {
          if (batchKind === 'delete') batchRemove.mutate()
          else if (batchKind) batchStatus.mutate(batchKind === 'enable')
        }}
      />
      {removing ? (
        <PositionDeleteDialog
          key={removing.id}
          position={removing}
          peers={items.filter((item) => item.id !== removing.id)}
          placement={
            removing.scope === 'global'
              ? t('positions.disposePlaceGlobal')
              : t('positions.disposePlaceDept', {
                  department:
                    departmentLabel(removing, departmentsSeeded.items) ||
                    removing.department ||
                    t('common.dash'),
                })
          }
          disablePending={toggle.isPending}
          deletePending={remove.isPending}
          onClose={() => setRemoving(undefined)}
          onDisable={() =>
            toggle.mutate(
              { id: removing.id, enabled: false },
              {
                onSuccess: () => {
                  setRemoving(undefined)
                  toast.success(
                    t('positions.disposeDisabled', { name: removing.name })
                  )
                },
              }
            )
          }
          onDelete={() => remove.mutate(removing)}
        />
      ) : null}
    </div>
  )
}

function MetricCard({
  label,
  value,
  unit,
  icon,
  valueClass,
  iconClass,
}: {
  label: string
  value: ReactNode
  unit: string
  icon: string
  valueClass?: string
  iconClass: string
}) {
  return (
    <article className='flex items-center justify-between rounded-xl bg-surface-container-lowest p-4 shadow-sm'>
      <div className='min-w-0'>
        <p className='mb-1 font-label-sm tracking-wider text-foreground-muted-light uppercase'>
          {label}
        </p>
        <p className={cn('font-headline-lg font-semibold', valueClass)}>
          {value}{' '}
          <span className='font-body-sm font-normal text-foreground-muted-light'>
            {unit}
          </span>
        </p>
      </div>
      <div
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-lg',
          iconClass
        )}
      >
        <MaterialIcon name={icon} size={22} />
      </div>
    </article>
  )
}

function CountText({ text, count }: { text: string; count: number }) {
  const [before, after = ''] = text.split('__COUNT__')
  if (!text.includes('__COUNT__')) return <span>{text}</span>
  return (
    <span>
      {before}
      <strong className='font-body-md-medium text-on-surface'>{count}</strong>
      {after}
    </span>
  )
}

function departmentOptions(list: Department[]) {
  const byId = new Map(list.map((item) => [item.id, item]))
  const children = new Map<string, Department[]>()
  const roots: Department[] = []
  for (const item of list) {
    const parent = item.parentId ? byId.get(item.parentId) : undefined
    if (!parent) roots.push(item)
    else {
      const bucket = children.get(parent.id) ?? []
      bucket.push(item)
      children.set(parent.id, bucket)
    }
  }
  const rows: { id: string; label: string }[] = []
  function walk(node: Department, parent?: Department) {
    const grand = parent?.parentId ? byId.get(parent.parentId) : undefined
    rows.push({
      id: node.id,
      label: parent && grand ? `↳ ${parent.name} / ${node.name}` : node.name,
    })
    for (const child of children.get(node.id) ?? []) walk(child, node)
  }
  for (const root of roots) walk(root)
  return rows
}

function departmentLabel(item: Position, departments: Department[]) {
  const dept = item.departmentId
    ? departments.find((row) => row.id === item.departmentId)
    : undefined
  if (!dept) return item.department
  const parent = dept.parentId
    ? departments.find((row) => row.id === dept.parentId)
    : undefined
  const grand = parent?.parentId
    ? departments.find((row) => row.id === parent.parentId)
    : undefined
  if (parent && grand) return `${parent.name} / ${dept.name}`
  return dept.name || item.department
}

function gradeText(
  grade: string | null | undefined,
  t: (key: string, options?: Record<string, unknown>) => string
) {
  if (!grade) return t('positions.gradeNone')
  const series = grade.charAt(0)
  if (series === 'P') return t('positions.gradeP', { grade })
  if (series === 'M') return t('positions.gradeM', { grade })
  if (series === 'O') return t('positions.gradeO', { grade })
  if (series === 'S') return t('positions.gradeS', { grade })
  return grade
}

function formatStamp(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function pageNumbers(current: number, total: number) {
  if (total <= 5) return Array.from({ length: total }, (_, index) => index + 1)
  const start = Math.min(Math.max(1, current - 1), Math.max(1, total - 2))
  return [start, start + 1, start + 2].filter((item) => item <= total)
}

function ActionDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive,
  pending,
  icon,
  onClose,
  onConfirm,
}: {
  open: boolean
  title: string
  description?: string
  confirmLabel: string
  destructive?: boolean
  pending?: boolean
  icon: string
  onClose: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  if (!open) return null
  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center p-4'>
      <button
        type='button'
        className='absolute inset-0 bg-black/40 backdrop-blur-sm'
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div
        role='dialog'
        aria-modal='true'
        className='relative w-full max-w-sm rounded-xl bg-surface-container-lowest p-6 text-center shadow-xl'
      >
        <div
          className={cn(
            'mx-auto mb-4 flex size-12 items-center justify-center rounded-full',
            destructive
              ? 'bg-status-destructive-bg-light text-status-destructive'
              : 'bg-secondary-fixed text-secondary'
          )}
        >
          <MaterialIcon name={icon} size={28} />
        </div>
        <h4 className='font-headline-sm text-foreground-light'>{title}</h4>
        {description ? (
          <p className='mt-1 font-body-sm text-foreground-muted-light'>
            {description}
          </p>
        ) : null}
        <div className='mt-4 flex items-center gap-2'>
          <Button
            variant='secondary'
            className='flex-1'
            disabled={pending}
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            className='flex-1'
            isLoading={pending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

function emptyPosition(): Position {
  return {
    id: '',
    code: '',
    name: '',
    scope: 'department',
    department: '',
    members: 0,
    sortOrder: 100,
    enabled: true,
    grade: '',
    description: '',
  }
}

function usePositionDismiss(onClose: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
}

function PositionSwitch({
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
        checked ? 'bg-status-success' : 'bg-surface-container-high'
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 left-0.5 size-5 rounded-full bg-white transition-transform',
          checked && 'translate-x-5'
        )}
      />
    </button>
  )
}

function PositionRequired() {
  return <span className='text-status-destructive'>*</span>
}

function generatedCode(name: string) {
  const suffix = Math.floor(10 + Math.random() * 90)
  const slug = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 12)
  return slug ? `POS_${slug}_${suffix}` : `POS_ROLE_${suffix}`
}

function PositionForm({
  existing,
  departments,
  onClose,
  onSaved,
}: {
  existing?: Position
  departments: Department[]
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  usePositionDismiss(onClose)
  const [baseline] = useState<Position>(() =>
    existing ? { ...existing } : emptyPosition()
  )
  const [draft, setDraft] = useState<Position>(baseline)
  const extraGrades =
    draft.grade && !GRADES.includes(draft.grade) ? [draft.grade] : []
  const gradeValid = !draft.grade || GRADE_PATTERN.test(draft.grade)
  const global = draft.scope === 'global'
  const canSubmit =
    Boolean(draft.name.trim()) &&
    Boolean(draft.code.trim()) &&
    gradeValid &&
    (global || Boolean(draft.departmentId))
  const save = useMutation({
    mutationFn: () =>
      positionsApi.save(
        {
          ...draft,
          name: draft.name.trim(),
          code: draft.code.trim(),
          scope: global ? 'global' : 'department',
          departmentId: global ? undefined : draft.departmentId,
        },
        Boolean(existing)
      ),
    onSuccess: onSaved,
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  const choices = departmentOptions(departments)

  function setScope(next: Position['scope']) {
    setDraft((current) => ({
      ...current,
      scope: next,
      departmentId: next === 'global' ? undefined : current.departmentId,
      department: next === 'global' ? '' : current.department,
    }))
  }

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4'>
      <button
        type='button'
        className='absolute inset-0 bg-black/50 backdrop-blur-sm'
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='pos-form-title'
        className='relative my-auto flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl bg-surface-container-lowest shadow-xl'
      >
        <div className='flex items-center justify-between gap-3 border-b border-surface-container-low px-6 py-4'>
          <div className='flex min-w-0 items-center gap-3'>
            <div className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary-fixed text-secondary'>
              <MaterialIcon name={existing ? 'edit_note' : 'badge'} size={20} />
            </div>
            <div className='min-w-0'>
              <h2
                id='pos-form-title'
                className='font-headline-sm text-foreground-light'
              >
                {existing
                  ? t('positions.formEditTitle')
                  : t('positions.formCreateTitle')}
              </h2>
              <p className='font-body-sm text-foreground-muted-light'>
                {t('positions.formSubtitle')}
              </p>
            </div>
          </div>
          <button
            type='button'
            className='flex size-8 items-center justify-center rounded-lg text-foreground-muted-light hover:bg-surface-container-low hover:text-on-surface'
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='flex flex-col gap-4 overflow-y-auto px-6 py-4'>
          <div className='flex flex-col gap-2'>
            <Label className='flex items-center gap-1 font-label-sm font-medium'>
              {t('positions.scopeType')}
              <PositionRequired />
            </Label>
            <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
              <button
                type='button'
                aria-pressed={global}
                className={cn(
                  'flex items-start gap-2.5 rounded-lg border-2 bg-surface-container-low p-3 text-left transition-colors',
                  global
                    ? 'border-secondary bg-secondary-fixed/20'
                    : 'border-transparent hover:bg-surface-container-high/40'
                )}
                onClick={() => setScope('global')}
              >
                <span className='mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-secondary'>
                  {global ? (
                    <span className='size-2 rounded-full bg-secondary' />
                  ) : null}
                </span>
                <span className='flex flex-col gap-0.5'>
                  <span className='inline-flex items-center gap-1 font-body-sm font-medium text-on-surface'>
                    <MaterialIcon
                      name='public'
                      size={16}
                      className='text-secondary'
                    />
                    {t('positions.scopeGlobal')}
                  </span>
                  <span className='font-label-sm text-foreground-muted-light'>
                    {t('positions.scopeGlobalBody')}
                  </span>
                </span>
              </button>
              <button
                type='button'
                aria-pressed={!global}
                className={cn(
                  'flex items-start gap-2.5 rounded-lg border-2 bg-surface-container-low p-3 text-left transition-colors',
                  !global
                    ? 'border-secondary bg-secondary-fixed/20'
                    : 'border-transparent hover:bg-surface-container-high/40'
                )}
                onClick={() => setScope('department')}
              >
                <span className='mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-secondary'>
                  {!global ? (
                    <span className='size-2 rounded-full bg-secondary' />
                  ) : null}
                </span>
                <span className='flex flex-col gap-0.5'>
                  <span className='inline-flex items-center gap-1 font-body-sm font-medium text-on-surface'>
                    <MaterialIcon name='domain' size={16} />
                    {t('positions.scopeDept')}
                  </span>
                  <span className='font-label-sm text-foreground-muted-light'>
                    {t('positions.scopeDeptBody')}
                  </span>
                </span>
              </button>
            </div>
          </div>

          <div className='flex flex-col gap-2'>
            <div className='flex items-center justify-between gap-2'>
              <Label className='flex items-center gap-1 font-label-sm font-medium'>
                {t('positions.deptLimit')}
                {global ? null : <PositionRequired />}
              </Label>
              <span
                className={cn(
                  'font-label-sm',
                  global
                    ? 'text-secondary'
                    : 'text-foreground-muted-light'
                )}
              >
                {global
                  ? t('positions.deptGlobalHint')
                  : t('positions.deptHelper')}
              </span>
            </div>
            <Select
              value={draft.departmentId || '__unset__'}
              disabled={global}
              onValueChange={(value) => {
                const department = departments.find((item) => item.id === value)
                setDraft({
                  ...draft,
                  scope: 'department',
                  departmentId: value === '__unset__' ? undefined : value,
                  department: department?.name ?? '',
                })
              }}
            >
              <SelectTrigger className={cn(FIELD, global && 'opacity-50')}>
                <SelectValue placeholder={t('positions.deptPlaceholder')} />
              </SelectTrigger>
              <SelectContent position='popper'>
                <SelectGroup>
                  <SelectItem value='__unset__'>
                    {t('positions.deptPlaceholder')}
                  </SelectItem>
                  {choices.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
            <div className='flex flex-col gap-2'>
              <Label className='flex items-center gap-1 font-label-sm font-medium'>
                {t('positions.name')}
                <PositionRequired />
              </Label>
              <Input
                value={draft.name}
                maxLength={64}
                placeholder={t('positions.namePlaceholder')}
                className={FIELD}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
              />
            </div>
            <div className='flex flex-col gap-2'>
              <Label className='flex items-center justify-between font-label-sm font-medium'>
                <span className='inline-flex items-center gap-1'>
                  {t('positions.codeLabel')}
                  <PositionRequired />
                </span>
                {existing ? null : (
                  <button
                    type='button'
                    className='font-label-sm font-normal text-secondary hover:underline'
                    onClick={() => {
                      setDraft((current) => ({
                        ...current,
                        code: generatedCode(current.name),
                      }))
                      toast.success(t('positions.codeGenerated'))
                    }}
                  >
                    {t('positions.codeGenerate')}
                  </button>
                )}
              </Label>
              <Input
                value={draft.code}
                disabled={Boolean(existing)}
                placeholder={t('positions.codePlaceholder')}
                className={cn(FIELD, 'font-code-sm uppercase')}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    code: event.target.value.toUpperCase(),
                  })
                }
              />
            </div>
          </div>

          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
            <div className='flex flex-col gap-2'>
              <Label className='font-label-sm font-medium'>
                {t('positions.gradeLabel')}
              </Label>
              <Select
                value={draft.grade || '__none__'}
                onValueChange={(value) =>
                  setDraft({
                    ...draft,
                    grade: value === '__none__' ? '' : value,
                  })
                }
              >
                <SelectTrigger className={FIELD}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position='popper'>
                  <SelectGroup>
                    <SelectItem value='__none__'>
                      {t('positions.gradeNone')}
                    </SelectItem>
                  </SelectGroup>
                  {extraGrades.length > 0 ? (
                    <SelectGroup>
                      {extraGrades.map((grade) => (
                        <SelectItem key={grade} value={grade}>
                          {grade}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ) : null}
                  {(['P', 'M', 'O', 'S'] as const).map((series) => (
                    <SelectGroup key={series}>
                      <SelectLabel>
                        {t(
                          series === 'P'
                            ? 'positions.gradeP'
                            : series === 'M'
                              ? 'positions.gradeM'
                              : series === 'O'
                                ? 'positions.gradeO'
                                : 'positions.gradeS',
                          { grade: `${series}1-${series}9` }
                        )}
                      </SelectLabel>
                      {GRADES.filter((grade) => grade.startsWith(series)).map(
                        (grade) => (
                          <SelectItem key={grade} value={grade}>
                            {grade}
                          </SelectItem>
                        )
                      )}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className='flex flex-col gap-2'>
              <Label className='flex items-center justify-between font-label-sm font-medium'>
                <span>{t('positions.sortLabel')}</span>
                <span className='font-normal text-foreground-muted-light'>
                  {t('positions.sortHint')}
                </span>
              </Label>
              <Input
                type='number'
                min={0}
                max={9999}
                value={String(draft.sortOrder)}
                aria-label={t('positions.sortLabel')}
                className={FIELD}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    sortOrder: Math.max(0, Number(event.target.value) || 0),
                  })
                }
              />
            </div>
          </div>

          <div className='flex flex-col gap-2'>
            <Label className='font-label-sm font-medium'>
              {t('positions.dutyLabel')}
            </Label>
            <Textarea
              rows={3}
              value={draft.description ?? ''}
              placeholder={t('positions.dutyPlaceholder')}
              className='min-h-20 resize-none rounded-lg border-transparent bg-surface-container-low shadow-none focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-secondary/40'
              onChange={(event) =>
                setDraft({ ...draft, description: event.target.value })
              }
            />
          </div>

          <div className='flex items-center justify-between gap-3 rounded-lg bg-surface-container-low/60 p-3'>
            <div className='flex flex-col gap-0.5'>
              <span className='font-body-sm font-medium text-on-surface'>
                {t('positions.statusTitle')}
              </span>
              <p className='font-label-sm text-foreground-muted-light'>
                {t('positions.statusHint')}
              </p>
            </div>
            <PositionSwitch
              id='pos-enabled'
              label={t('positions.statusTitle')}
              checked={draft.enabled}
              onCheckedChange={(value) =>
                setDraft({ ...draft, enabled: value })
              }
            />
          </div>
        </div>

        <div className='flex flex-wrap items-center justify-between gap-3 border-t border-surface-container-low px-6 py-4'>
          <span className='inline-flex items-center gap-1 font-label-sm text-foreground-muted-light'>
            <MaterialIcon
              name='verified_user'
              size={16}
              className='text-status-info'
            />
            {t('positions.formFoot')}
          </span>
          <div className='flex items-center gap-2'>
            <Button variant='secondary' onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              isLoading={save.isPending}
              disabled={!canSubmit}
              onClick={() => save.mutate()}
            >
              {t('positions.submit')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

