import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { Role } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { rolesApi, type PermissionGroup } from '@/api/system'
import { SEED_ROLES } from '@/lib/demo-seed'
import { withSeed } from '@/lib/seeded-list'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { AppPagination } from '@/components/business/app-pagination'
import { DemoMark } from '@/components/business/demo-mark'
import { BlockSkeleton } from '@/components/business/block-skeleton'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import { SurfaceCard } from '@/components/business/surface-card'
import { useAuditDrawer } from '@/components/providers/audit-drawer-context'
import { RoleAssignUsersDialog } from '@/features/system/role-assign-users-dialog'

const FIELD =
  'rounded-lg border-input bg-transparent shadow-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20'

const MATRIX_CHECK =
  'size-4 rounded border-border-light shadow-none focus-visible:ring-0 data-[state=checked]:border-secondary data-[state=checked]:bg-secondary data-[state=checked]:text-on-secondary data-[state=indeterminate]:border-secondary data-[state=indeterminate]:bg-secondary data-[state=indeterminate]:text-transparent'

const ROLE_CODE = /^[A-Z][A-Z0-9_]{1,63}$/

function catalogCodes(groups: PermissionGroup[]) {
  return groups.flatMap((group) => group.permissions.map((item) => item.code))
}

function grantedCodes(permissions: string[] | undefined, all: string[]) {
  const codes = permissions ?? []
  if (codes.includes('*')) return all
  return codes
}

function sameRole(left: Role, right: Role) {
  return JSON.stringify(left) === JSON.stringify(right)
}

const ACTION_PREFIX =
  /^(查看|查询|读取|新增|新建|创建|编辑|修改|删除|维护|导出|发送|授权|分配|吊销|发布|调整|撤销|归档|定义|安装|浏览|批量)/

function stripVerb(label: string) {
  return label.replace(ACTION_PREFIX, '').trim()
}

function rowTitle(key: string, items: { label: string }[]) {
  if (items.length === 1) return items[0].label
  const counts = new Map<string, number>()
  for (const item of items) {
    const tail = stripVerb(item.label)
    if (!tail) continue
    counts.set(tail, (counts.get(tail) ?? 0) + 1)
  }
  const best = [...counts.entries()].sort(
    (left, right) => right[1] - left[1] || right[0].length - left[0].length
  )[0]
  if (best) return best[0]
  return key.split(':').filter(Boolean).pop() || key
}

function rowIcon(code: string, group: PermissionGroup) {
  const blob =
    `${code} ${group.code} ${group.label} ${group.icon ?? ''}`.toLowerCase()
  if (/dashboard|overview|概览|看板/.test(blob)) return 'dashboard'
  if (/user|account|用户/.test(blob)) return 'group'
  if (/dept|org|部门|组织/.test(blob)) return 'account_tree'
  if (/position|job|职位/.test(blob)) return 'badge'
  if (/role|角色/.test(blob)) return 'security'
  if (/dict|字典/.test(blob)) return 'menu_book'
  if (/component|组件/.test(blob)) return 'view_in_ar'
  if (/audit|审计/.test(blob)) return 'mark_email_read'
  if (/notice|msg|inbox|通知|消息/.test(blob)) return 'notifications'
  if (/file|文件/.test(blob)) return 'folder'
  if (/config|设置|参数/.test(blob)) return 'settings'
  return group.icon || 'key'
}

function matrixRows(group: PermissionGroup) {
  const buckets: { key: string; items: PermissionGroup['permissions'] }[] = []
  const index = new Map<string, number>()
  for (const item of group.permissions) {
    const parts = item.code.split(':').filter(Boolean)
    const key = parts.length > 1 ? parts.slice(0, -1).join(':') : item.code
    const at = index.get(key)
    if (at == null) {
      index.set(key, buckets.length)
      buckets.push({ key, items: [item] })
    } else buckets[at].items.push(item)
  }
  return buckets.map((bucket) => ({
    key: bucket.key,
    code: bucket.key,
    title: rowTitle(bucket.key, bucket.items),
    icon: rowIcon(bucket.key, group),
    items: bucket.items,
  }))
}

function riskyAction(code: string, label: string) {
  return /delete|remove|revoke|destroy|删除|撤回|吊销|废止|物理/.test(
    `${code} ${label}`.toLowerCase()
  )
}

function MatrixCheck({
  checked,
  disabled,
  onCheckedChange,
  className,
}: {
  checked: boolean | 'indeterminate'
  disabled?: boolean
  onCheckedChange: (value: boolean) => void
  className?: string
}) {
  return (
    <span className='relative inline-flex'>
      <Checkbox
        checked={checked}
        disabled={disabled}
        className={cn(MATRIX_CHECK, className)}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      />
      {checked === 'indeterminate' ? (
        <span className='pointer-events-none absolute inset-0 flex items-center justify-center'>
          <span className='h-0.5 w-2 rounded-full bg-on-secondary' />
        </span>
      ) : null}
    </span>
  )
}

export function RolesPage() {
  const { t } = useTranslation()
  const { open: openAudit } = useAuditDrawer()
  const { can, canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const catalog = useQuery({
    queryKey: ['permissions', 'catalog'],
    queryFn: rolesApi.permissions,
  })
  const [selectedId, setSelectedId] = useState<string>()
  const [pendingId, setPendingId] = useState<string>()
  const [creating, setCreating] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [appliedKeyword, setAppliedKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [saveIntent, setSaveIntent] = useState<'profile' | 'permissions'>()
  const query = useQuery({
    queryKey: ['roles', 'page', page, pageSize, appliedKeyword],
    queryFn: () =>
      rolesApi.page({
        current: page,
        size: pageSize,
        keyword: appliedKeyword || undefined,
      }),
  })
  const rolesSeeded = withSeed(query.data?.records, SEED_ROLES, {
    error: query.error,
    pending: query.isPending,
  })
  const listSelectedId = selectedId ?? rolesSeeded.items[0]?.id
  const detail = useQuery({
    queryKey: ['roles', 'detail', listSelectedId],
    queryFn: () => rolesApi.detail(listSelectedId!),
    enabled: Boolean(listSelectedId) && !rolesSeeded.seeded,
  })
  const selected =
    detail.data ??
    rolesSeeded.items.find((role) => role.id === listSelectedId) ??
    rolesSeeded.items[0]
  const [draft, setDraft] = useState<Role | undefined>()
  const current =
    draft && selected && draft.id === selected.id ? draft : selected
  const dirty = Boolean(current && selected && !sameRole(current, selected))
  const profileDirty = Boolean(
    current &&
    selected &&
    (current.name !== selected.name ||
      current.description !== selected.description ||
      current.enabled !== selected.enabled)
  )
  const permissionDirty = Boolean(
    current &&
    selected &&
    JSON.stringify(current.permissions ?? []) !==
      JSON.stringify(selected.permissions ?? [])
  )
  const { data: catalogGroups } = catalog
  const groups = useMemo(() => catalogGroups ?? [], [catalogGroups])
  const allCodes = useMemo(() => catalogCodes(groups), [groups])
  const filtered = rolesSeeded.items
  const rolesTotal = rolesSeeded.seeded
    ? filtered.length
    : Number(query.data?.total ?? 0)

  const save = useMutation({
    mutationFn: (role: Role) => rolesApi.save(role, true),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['roles'] })
      setDraft(undefined)
      toast.success(t('common.ok'))
    },
    onError: () => toast.error(t('common.error')),
    onSettled: () => setSaveIntent(undefined),
  })

  const remove = useMutation({
    mutationFn: (role: Role) => rolesApi.remove(role.id),
    onSuccess: async (_data, role) => {
      setDeleteOpen(false)
      setDraft(undefined)
      const next =
        rolesSeeded.items.find((item) => item.id !== role.id)?.id ?? undefined
      setSelectedId(next)
      await queryClient.invalidateQueries({ queryKey: ['roles'] })
      toast.success(t('roles.deleted', { name: role.name }))
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : t('common.error')),
  })

  function revertProfile() {
    if (!current || !selected) return
    const next: Role = {
      ...current,
      name: selected.name,
      description: selected.description,
      enabled: selected.enabled,
    }
    setDraft(sameRole(next, selected) ? undefined : next)
  }

  function revertPermissions() {
    if (!current || !selected) return
    const next: Role = { ...current, permissions: selected.permissions }
    setDraft(sameRole(next, selected) ? undefined : next)
  }

  function publish(intent: 'profile' | 'permissions') {
    if (!current || !current.name.trim()) return
    if (current.systemBuiltin || current.code === 'SUPER_ADMIN') return
    setSaveIntent(intent)
    save.mutate(current)
  }

  function chooseRole(id: string) {
    if (current?.id === id) return
    if (dirty) {
      setPendingId(id)
      return
    }
    setSelectedId(id)
    setDraft(undefined)
  }

  if (!authPending && !canOpen('/system/roles')) return <Forbidden />

  const locked = Boolean(
    current?.systemBuiltin || current?.code === 'SUPER_ADMIN'
  )
  const canDelete =
    Boolean(current) &&
    !locked &&
    !rolesSeeded.seeded &&
    can('role:delete')
  const nameOk = Boolean(current?.name.trim())

  return (
    <div className='flex flex-col'>
      <div className='mb-space-md flex flex-wrap items-center justify-between gap-space-sm border-b border-border-light/60 pt-space-md pb-space-md'>
        <div className='flex items-center gap-space-xs font-body-sm text-foreground-muted-light'>
          <Link
            to='/overview'
            className='transition-colors hover:text-on-surface'
          >
            {t('nav.workbench')}
          </Link>
          <span className='font-label-sm text-outline-variant'>/</span>
          <span>{t('nav.system')}</span>
          <span className='font-label-sm text-outline-variant'>/</span>
          <span className='font-body-md-medium text-on-surface'>
            {t('nav.roles')}
          </span>
        </div>
        <div className='flex items-center gap-space-xs font-label-sm text-foreground-muted-light'>
          <span className='inline-block size-2 rounded-full bg-status-success' />
          <span>{t('roles.synced')}</span>
          <span className='ml-1 rounded bg-surface-subtle-light px-1.5 py-0.5 font-code-sm text-on-surface-variant'>
            {t('roles.version')}
          </span>
        </div>
      </div>
      <div className='mb-space-lg flex flex-col justify-between gap-space-md border-b border-border-light/60 pb-space-lg lg:flex-row lg:items-center'>
        <div className='space-y-1'>
          <div className='flex flex-wrap items-center gap-space-sm'>
            <h1 className='font-headline-lg tracking-tight text-on-surface'>
              {t('roles.title')}
            </h1>
            <span className='rounded bg-surface-container-high px-2 py-0.5 font-code-sm font-label-md text-secondary'>
              {t('roles.badge')}
            </span>
          </div>
          <p className='max-w-4xl font-body-md text-foreground-muted-light'>
            {t('roles.subtitle')}
          </p>
        </div>
        <div className='flex shrink-0 items-center gap-space-sm self-start lg:self-center'>
          <button
            type='button'
            className='inline-flex items-center gap-space-xs rounded-lg border border-border-light bg-surface-container-lowest px-3 py-2 font-label-md text-on-surface shadow-sm transition-all hover:bg-surface-subtle-light'
            onClick={() => openAudit()}
          >
            <MaterialIcon name='history' size={18} />
            <span>{t('roles.audit')}</span>
          </button>
          <Button
            className='h-auto px-3.5 py-2 font-label-md shadow-sm'
            onClick={() => setCreating(true)}
          >
            <MaterialIcon name='add' size={18} />
            {t('roles.create')}
          </Button>
        </div>
      </div>
      {rolesSeeded.seeded ? (
        <div className='mb-space-md flex flex-wrap items-center gap-2 font-body-sm text-foreground-muted-light'>
          <DemoMark />
          <span>
            当前角色列表来自本地演示种子（接口无数据或不可用时注入）。
          </span>
        </div>
      ) : null}
      <PageStatus
        error={Boolean(query.error) && !rolesSeeded.seeded}
        onRetry={() => void query.refetch()}
      >
        <div className='grid grid-cols-1 items-start gap-space-lg lg:grid-cols-12'>
          <section className='flex flex-col gap-3 lg:col-span-4'>
            <SurfaceCard className='p-4'>
              <div className='mb-3 flex items-center justify-between gap-2'>
                <div className='flex items-center gap-2'>
                  <h2 className='font-headline-sm'>{t('roles.dictionary')}</h2>
                  <Badge>
                    {t('roles.listCount', { count: rolesSeeded.items.length })}
                  </Badge>
                </div>
                <RefreshButton
                  spinning={query.isFetching}
                  label={t('common.refresh')}
                  onClick={() => void query.refetch()}
                />
              </div>
              <div className='relative'>
                <MaterialIcon
                  name='search'
                  size={16}
                  className='absolute top-2.5 left-3 text-muted-foreground'
                />
                <Input
                  className='bg-transparent pl-9'
                  value={keyword}
                  placeholder={t('roles.search')}
                  onChange={(event) => setKeyword(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return
                    setAppliedKeyword(keyword.trim())
                    setPage(1)
                  }}
                />
              </div>
            </SurfaceCard>
            <div className='flex flex-col gap-3'>
              {query.isPending && !rolesSeeded.seeded ? (
                <SurfaceCard>
                  <BlockSkeleton rows={5} />
                </SurfaceCard>
              ) : filtered.length === 0 ? (
                <SurfaceCard>
                  <EmptyPanel
                    dense
                    title={t('common.empty')}
                    description={t('common.noResult')}
                  />
                </SurfaceCard>
              ) : (
                filtered.map((role) => {
                  const active = current?.id === role.id
                  const isSuper = role.code === 'SUPER_ADMIN'
                  const builtin = role.systemBuiltin || isSuper
                  const catalogTotal = allCodes.length
                  const selectedCount =
                    role.permissionCount ??
                    grantedCodes(role.permissions, allCodes).length
                  const coversAll =
                    (role.permissions ?? []).includes('*') ||
                    (isSuper && catalogTotal > 0) ||
                    (catalogTotal > 0 && selectedCount >= catalogTotal)
                  const permissionSummary = coversAll
                    ? t('roles.allPermissions', {
                        selected: catalogTotal || selectedCount,
                        total: catalogTotal || selectedCount,
                      })
                    : t('roles.authorizedShort', {
                        selected: selectedCount,
                        total: catalogTotal || selectedCount,
                      })
                  return (
                    <button
                      key={role.id}
                      type='button'
                      onClick={() => chooseRole(role.id)}
                      className={cn(
                        'w-full rounded-xl bg-surface-container-lowest p-4 text-left shadow-xs transition-all',
                        active
                          ? 'border-2 border-secondary shadow-sm ring-4 ring-secondary/10'
                          : 'border border-border-light/80 hover:border-outline-variant hover:shadow-sm',
                        !role.enabled && 'opacity-80'
                      )}
                    >
                      <span className='mb-2 flex items-center justify-between gap-2'>
                        <span className='min-w-0 truncate font-code-sm text-xs font-semibold text-foreground-muted-light'>
                          {role.code}
                        </span>
                        <Badge
                          tone={
                            isSuper
                              ? 'brand'
                              : role.enabled
                                ? 'success'
                                : 'default'
                          }
                        >
                          {isSuper
                            ? t('roles.locked')
                            : role.enabled
                              ? t('roles.statusActive')
                              : t('roles.statusStopped')}
                        </Badge>
                      </span>
                      <h2
                        className={cn(
                          'mb-2 font-body-md-medium leading-snug',
                          role.enabled
                            ? 'text-on-surface'
                            : 'text-foreground-muted-light'
                        )}
                      >
                        {role.name}
                      </h2>
                      <span className='flex items-center justify-between gap-2 border-t border-border-light/60 pt-2 font-body-sm text-on-surface-variant'>
                        <span className='truncate'>
                          {t('roles.memberCount', { count: role.members })}
                          {isSuper
                            ? ` · ${t('roles.systemBuiltin')}`
                            : builtin
                              ? ` · ${t('roles.builtinShort')}`
                              : ''}
                        </span>
                        <span className='max-w-[55%] shrink-0 truncate text-right font-code-sm text-[11px]'>
                          {permissionSummary}
                        </span>
                      </span>
                    </button>
                  )
                })
              )}
              {!rolesSeeded.seeded && rolesTotal > pageSize ? (
                <AppPagination
                  page={page}
                  pageSize={pageSize}
                  total={rolesTotal}
                  onPageChange={setPage}
                  className='rounded-xl bg-surface-container-lowest px-2'
                />
              ) : null}
            </div>
          </section>
          {query.isPending && !rolesSeeded.seeded ? (
            <SurfaceCard className='border border-border-light/80 p-space-lg shadow-xs lg:col-span-8'>
              <BlockSkeleton rows={8} />
            </SurfaceCard>
          ) : current ? (
            <div className='flex flex-col gap-space-lg lg:col-span-8'>
              <SurfaceCard className='overflow-hidden border border-border-light/80 shadow-xs'>
                <div className='flex flex-wrap items-center justify-between gap-space-sm border-b border-border-light/60 bg-surface-muted-light/40 px-space-lg py-space-md'>
                  <div className='flex items-center gap-space-sm'>
                    <div className='flex size-8 items-center justify-center rounded-lg bg-secondary-fixed text-secondary'>
                      <MaterialIcon name='badge' size={20} />
                    </div>
                    <div>
                      <h2 className='font-headline-sm text-on-surface'>
                        {t('roles.basic')}
                      </h2>
                      <p className='font-body-sm text-foreground-muted-light'>
                        {t('roles.basicHint')}
                      </p>
                    </div>
                  </div>
                  <div className='flex items-center gap-space-xs'>
                    <Button
                      className='h-auto bg-secondary px-space-md py-space-sm font-body-md-medium text-body-md-medium text-on-secondary hover:bg-secondary/90'
                      onClick={() => setAssignOpen(true)}
                    >
                      {t('roles.batchAssign')}
                    </Button>
                    <Button
                      variant='outline'
                      className='h-auto border-border-light px-3 py-1.5 font-label-md text-foreground-muted-light hover:text-on-surface'
                      disabled={!profileDirty || save.isPending}
                      onClick={revertProfile}
                    >
                      {t('roles.resetProfile')}
                    </Button>
                    <Button
                      className='h-auto px-3.5 py-1.5 font-label-md'
                      disabled={
                        locked || !profileDirty || !nameOk || save.isPending
                      }
                      isLoading={save.isPending && saveIntent === 'profile'}
                      onClick={() => publish('profile')}
                    >
                      {t('roles.saveProfile')}
                    </Button>
                    {canDelete ? (
                      <Button
                        variant='outline'
                        className='h-auto border-status-destructive/30 px-3 py-1.5 font-label-md text-status-destructive hover:bg-status-destructive/10 hover:text-status-destructive'
                        disabled={remove.isPending}
                        onClick={() => setDeleteOpen(true)}
                      >
                        <MaterialIcon name='delete' size={16} />
                        {t('roles.delete')}
                      </Button>
                    ) : null}
                  </div>
                </div>
                <div className='space-y-space-md p-space-lg'>
                  <div className='grid grid-cols-1 gap-space-md md:grid-cols-2'>
                    <div className='flex flex-col gap-2'>
                      <Label className='font-label-md text-on-surface'>
                        {t('roles.name')}
                        <span className='text-status-destructive'> *</span>
                      </Label>
                      <Input
                        value={current.name}
                        maxLength={64}
                        disabled={locked}
                        className={cn('h-9 font-body-md', FIELD)}
                        onChange={(event) =>
                          setDraft({ ...current, name: event.target.value })
                        }
                      />
                      <p className='font-label-sm text-foreground-muted-light'>
                        {t('roles.nameHint')}
                      </p>
                    </div>
                    <div className='flex flex-col gap-2'>
                      <div className='flex items-center justify-between gap-2'>
                        <Label className='font-label-md text-on-surface'>
                          {t('roles.codeUnique')}
                          <span className='text-status-destructive'> *</span>
                        </Label>
                        <span className='font-label-sm text-foreground-muted-light'>
                          {t('roles.codeReadonly')}
                        </span>
                      </div>
                      <div className='relative'>
                        <Input
                          value={current.code}
                          readOnly
                          disabled
                          className='h-9 cursor-not-allowed border-input bg-transparent pr-9 font-code-sm text-on-surface-variant shadow-none select-all'
                        />
                        <MaterialIcon
                          name='lock'
                          size={16}
                          className='absolute top-2.5 right-2.5 text-foreground-muted-light'
                        />
                      </div>
                      <p className='font-label-sm text-foreground-muted-light'>
                        {t('roles.codeLockedHint')}
                      </p>
                    </div>
                    <div className='flex flex-col gap-2'>
                      <Label className='font-label-md text-on-surface'>
                        {t('roles.statusLabel')}
                      </Label>
                      <div className='flex h-9 items-center justify-between rounded-lg border border-border-light bg-surface-container-lowest px-3'>
                        <span className='inline-flex items-center gap-2 font-body-sm text-on-surface'>
                          <span
                            className={cn(
                              'size-2 rounded-full',
                              current.enabled
                                ? 'bg-status-success'
                                : 'bg-foreground-muted-light'
                            )}
                          />
                          {current.enabled
                            ? t('roles.statusRunning')
                            : t('roles.statusHalted')}
                        </span>
                        <Switch
                          checked={current.enabled}
                          disabled={locked}
                          onCheckedChange={(enabled) =>
                            setDraft({ ...current, enabled })
                          }
                        />
                      </div>
                    </div>
                    <div className='flex flex-col gap-2'>
                      <Label className='font-label-md text-on-surface'>
                        {t('roles.membersLabel')}
                      </Label>
                      <div className='flex h-9 items-center justify-between rounded-lg border border-border-light bg-surface-subtle-light/50 px-3 font-body-sm'>
                        <span className='text-on-surface'>
                          {t('roles.membersLead')}
                          <strong className='font-body-md-medium'>
                            {current.members}
                          </strong>
                          {t('roles.membersTail')}
                        </span>
                        <Link
                          to='/system/roles/$roleId/users'
                          params={{ roleId: current.id }}
                          className='inline-flex items-center gap-0.5 font-body-md-medium text-secondary hover:underline'
                        >
                          {t('roles.viewMembers')}
                          <MaterialIcon name='arrow_forward' size={14} />
                        </Link>
                      </div>
                    </div>
                  </div>
                  <div className='flex flex-col gap-2'>
                    <Label className='font-label-md text-on-surface'>
                      {t('roles.duty')}
                    </Label>
                    <Textarea
                      value={current.description}
                      maxLength={256}
                      rows={2}
                      disabled={locked}
                      className={cn(
                        'min-h-0 resize-none p-2.5 font-body-sm',
                        FIELD
                      )}
                      onChange={(event) =>
                        setDraft({
                          ...current,
                          description: event.target.value,
                        })
                      }
                    />
                  </div>
                  <div className='flex items-start gap-space-sm rounded-lg border border-status-info/20 bg-status-info-bg-light p-space-md text-on-surface dark:bg-status-info-bg-dark/40'>
                    <MaterialIcon
                      name='info'
                      size={20}
                      className='mt-0.5 shrink-0 text-status-info'
                    />
                    <div className='space-y-1 font-body-sm'>
                      <div className='font-body-md-medium text-status-info'>
                        {t('roles.scopeTitle')}
                      </div>
                      <p className='leading-relaxed text-foreground-muted-light'>
                        {t('roles.scopeHintBefore')}
                        <strong className='font-body-md-medium text-on-surface'>
                          {t('roles.scopeHintEmphasis')}
                        </strong>
                        {t('roles.scopeHintAfter')}
                      </p>
                    </div>
                  </div>
                </div>
              </SurfaceCard>
              <SurfaceCard className='overflow-hidden border border-border-light/80 shadow-xs'>
                <PermissionPicker
                  groups={groups}
                  pending={catalog.isPending}
                  selected={grantedCodes(current.permissions, allCodes)}
                  locked={locked}
                  roleName={current.name}
                  memberCount={current.members}
                  canSave={!locked && permissionDirty && nameOk}
                  dirty={permissionDirty}
                  saving={save.isPending && saveIntent === 'permissions'}
                  onChange={(permissions) =>
                    setDraft({ ...current, permissions })
                  }
                  onCancel={revertPermissions}
                  onSave={() => publish('permissions')}
                />
              </SurfaceCard>
            </div>
          ) : (
            <SurfaceCard className='border border-border-light/80 p-space-lg shadow-xs lg:col-span-8'>
              <EmptyPanel
                title={t('common.empty')}
                description={t('common.noResult')}
              />
            </SurfaceCard>
          )}
        </div>
      </PageStatus>
      {creating ? (
        <CreateRoleDialog
          onClose={() => setCreating(false)}
          onSaved={async (id) => {
            setCreating(false)
            await queryClient.invalidateQueries({ queryKey: ['roles'] })
            if (id) setSelectedId(id)
          }}
        />
      ) : null}
      {assignOpen && current ? (
        <RoleAssignUsersDialog
          key={current.id}
          role={current}
          onClose={() => setAssignOpen(false)}
          onSaved={async () => {
            setAssignOpen(false)
            await queryClient.invalidateQueries({ queryKey: ['roles'] })
            await queryClient.invalidateQueries({
              queryKey: ['role-users', current.id],
            })
          }}
        />
      ) : null}
      {deleteOpen && current && canDelete ? (
        <DeleteRoleDialog
          role={current}
          pending={remove.isPending}
          onClose={() => setDeleteOpen(false)}
          onConfirm={() => remove.mutate(current)}
        />
      ) : null}
      <UnsavedRoleDialog
        open={Boolean(pendingId)}
        onClose={() => setPendingId(undefined)}
        onDiscard={() => {
          if (pendingId) setSelectedId(pendingId)
          setDraft(undefined)
          setPendingId(undefined)
        }}
      />
    </div>
  )
}

function PermissionPicker({
  groups,
  pending,
  selected,
  locked,
  roleName,
  memberCount,
  canSave,
  dirty,
  saving,
  onChange,
  onCancel,
  onSave,
}: {
  groups: PermissionGroup[]
  pending?: boolean
  selected: string[]
  locked: boolean
  roleName: string
  memberCount: number
  canSave: boolean
  dirty: boolean
  saving: boolean
  onChange: (codes: string[]) => void
  onCancel: () => void
  onSave: () => void
}) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const total = groups.reduce((sum, group) => sum + group.permissions.length, 0)
  const catalogList = groups.flatMap((group) =>
    group.permissions.map((item) => item.code)
  )
  const grantedCount = catalogList.filter((code) =>
    selected.includes(code)
  ).length
  const ratio = total === 0 ? 0 : Math.round((grantedCount / total) * 100)
  const allOn =
    catalogList.length > 0 &&
    catalogList.every((code) => selected.includes(code))
  const someOn = !allOn && catalogList.some((code) => selected.includes(code))
  const allCollapsed =
    groups.length > 0 && groups.every((group) => collapsed[group.code])

  function toggleCode(code: string, checked: boolean) {
    onChange(
      checked ? [...selected, code] : selected.filter((item) => item !== code)
    )
  }

  function toggleGroup(codes: string[], checked: boolean) {
    if (checked) {
      onChange([...new Set([...selected, ...codes])])
      return
    }
    const drop = new Set(codes)
    onChange(selected.filter((code) => !drop.has(code)))
  }

  return (
    <div>
      <div className='flex flex-col justify-between gap-space-md border-b border-border-light/60 bg-surface-muted-light/40 px-space-lg py-space-md md:flex-row md:items-center'>
        <div className='space-y-1'>
          <div className='flex flex-wrap items-center gap-space-xs'>
            <h2 className='font-headline-sm text-on-surface'>
              {t('roles.permissions')}
            </h2>
            <span className='rounded bg-secondary-fixed px-2 py-0.5 font-body-md-medium font-label-sm text-on-secondary-fixed'>
              {t('roles.selected', {
                selected: grantedCount,
                total,
                ratio,
              })}
            </span>
          </div>
          <div className='h-1.5 w-48 overflow-hidden rounded-full bg-border-light'>
            <div
              className='h-full rounded-full bg-secondary'
              style={{ width: `${ratio}%` }}
            />
          </div>
        </div>
        <div className='flex flex-wrap items-center gap-space-sm'>
          <label className='inline-flex cursor-pointer items-center gap-2 rounded px-2 py-1 font-body-sm text-on-surface select-none hover:bg-surface-subtle-light'>
            <MatrixCheck
              disabled={locked || total === 0}
              checked={allOn ? true : someOn ? 'indeterminate' : false}
              onCheckedChange={(value) => onChange(value ? catalogList : [])}
            />
            <span>{t('roles.selectAll')}</span>
          </label>
          <div className='h-4 w-px bg-border-light' />
          <button
            type='button'
            className='inline-flex items-center gap-1 rounded px-2 py-1 font-body-sm text-foreground-muted-light transition-colors hover:bg-surface-subtle-light hover:text-on-surface disabled:opacity-50'
            disabled={groups.length === 0}
            onClick={() =>
              setCollapsed(
                allCollapsed
                  ? {}
                  : Object.fromEntries(
                      groups.map((group) => [group.code, true])
                    )
              )
            }
          >
            <MaterialIcon
              name={allCollapsed ? 'unfold_more' : 'unfold_less'}
              size={16}
            />
            <span>
              {allCollapsed ? t('roles.expandAll') : t('roles.foldAll')}
            </span>
          </button>
          <Button
            className='h-auto bg-secondary px-3.5 py-1.5 font-label-md text-on-secondary shadow-sm hover:bg-secondary/90'
            disabled={!canSave || saving}
            isLoading={saving}
            onClick={onSave}
          >
            <MaterialIcon name='save' size={16} />
            {t('roles.savePermissions')}
          </Button>
        </div>
      </div>
      <div className='divide-y divide-border-light/60'>
        {groups.length === 0 && !pending ? (
          <div className='p-space-md'>
            <EmptyPanel
              dense
              title={t('common.empty')}
              description={t('roles.permissions')}
            />
          </div>
        ) : null}
        {groups.map((group, groupIndex) => {
          const codes = group.permissions.map((item) => item.code)
          const picked = codes.filter((code) => selected.includes(code)).length
          const groupState =
            picked === 0
              ? false
              : picked === codes.length
                ? true
                : 'indeterminate'
          const closed = collapsed[group.code]
          const complete = picked === codes.length && picked > 0
          const partial = picked > 0 && picked < codes.length
          const rows = matrixRows(group)
          return (
            <div
              key={group.code}
              className='space-y-space-sm p-space-md transition-colors hover:bg-surface-muted-light/20'
            >
              <div className='flex items-center justify-between gap-space-sm'>
                <button
                  type='button'
                  className='flex min-w-0 flex-wrap items-center gap-space-sm text-left'
                  onClick={() =>
                    setCollapsed((current) => ({
                      ...current,
                      [group.code]: !current[group.code],
                    }))
                  }
                >
                  <MaterialIcon
                    name='expand_more'
                    size={18}
                    className={cn(
                      'text-foreground-muted-light transition-transform',
                      closed && '-rotate-90'
                    )}
                  />
                  <span className='font-headline-sm text-on-surface'>
                    {groupIndex + 1}. {group.label}
                  </span>
                  <span
                    className={cn(
                      'rounded px-2 py-0.5 font-label-sm',
                      complete &&
                        'bg-status-success-bg-light text-status-success dark:bg-status-success-bg-dark',
                      partial &&
                        'bg-status-info-bg-light text-status-info dark:bg-status-info-bg-dark',
                      !complete &&
                        !partial &&
                        'bg-surface-subtle-light text-foreground-muted-light'
                    )}
                  >
                    {partial
                      ? t('roles.groupPartial', {
                          selected: picked,
                          total: codes.length,
                        })
                      : t('roles.groupSelected', {
                          selected: picked,
                          total: codes.length,
                        })}
                  </span>
                </button>
                <label className='inline-flex cursor-pointer items-center gap-1.5 font-label-sm text-foreground-muted-light hover:text-on-surface'>
                  <MatrixCheck
                    className='size-3.5'
                    checked={groupState}
                    disabled={locked || codes.length === 0}
                    onCheckedChange={(value) => toggleGroup(codes, value)}
                  />
                  <span>
                    {groupState === 'indeterminate'
                      ? t('roles.groupHalf')
                      : t('roles.selectGroup')}
                  </span>
                </label>
              </div>
              {closed
                ? null
                : rows.map((row, rowIndex) => (
                    <div
                      key={row.key}
                      className={cn(
                        'ml-6 flex flex-col justify-between gap-space-sm border-l-2 border-secondary/30 py-2.5 pr-2 pl-4 md:flex-row md:items-center',
                        rowIndex % 2 === 1 &&
                          'rounded-r-lg bg-surface-subtle-light/30'
                      )}
                    >
                      <div className='flex min-w-0 items-center gap-2'>
                        <MaterialIcon
                          name={row.icon}
                          size={16}
                          className='text-foreground-muted-light'
                        />
                        <span className='font-body-md-medium text-on-surface'>
                          {row.title}
                        </span>
                        <span className='truncate font-code-sm text-foreground-muted-light'>
                          {row.code}
                        </span>
                      </div>
                      <div className='flex flex-wrap items-center gap-space-md font-body-sm text-on-surface'>
                        {row.items.map((item) => {
                          const on = selected.includes(item.code)
                          const risk = riskyAction(item.code, item.label)
                          return (
                            <label
                              key={item.code}
                              className={cn(
                                'inline-flex cursor-pointer items-center gap-1.5 select-none',
                                risk &&
                                  !on &&
                                  'text-foreground-muted-light hover:text-status-destructive',
                                locked && 'cursor-not-allowed'
                              )}
                            >
                              <MatrixCheck
                                disabled={locked}
                                checked={on}
                                onCheckedChange={(value) =>
                                  toggleCode(item.code, value)
                                }
                              />
                              <span>{item.label}</span>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  ))}
            </div>
          )
        })}
      </div>
      <div className='sticky bottom-0 z-10 flex flex-col gap-space-sm border-t border-border-light/60 bg-surface-subtle-light/95 px-space-lg py-space-md backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex items-center gap-2 font-body-sm text-foreground-muted-light'>
          <MaterialIcon
            name='lock_clock'
            size={18}
            className='text-status-warning'
          />
          <span>
            {t('roles.tokenEffect', {
              name: roleName,
              count: memberCount,
            })}
          </span>
        </div>
        <div className='flex items-center gap-space-sm'>
          <Button
            variant='outline'
            className='h-auto border-border-light bg-surface-container-lowest px-3.5 py-1.5 font-label-md'
            disabled={!dirty || saving}
            onClick={onCancel}
          >
            {t('roles.cancelChanges')}
          </Button>
          <Button
            className='h-auto px-4 py-1.5 font-label-md shadow-sm'
            disabled={!canSave || saving}
            isLoading={saving}
            onClick={onSave}
          >
            <MaterialIcon name='check' size={16} />
            {t('roles.publish')}
          </Button>
        </div>
      </div>
    </div>
  )
}

const VIEW_TOKENS = new Set([
  'read',
  'list',
  'view',
  'query',
  'get',
  'tree',
  'detail',
])
const EDIT_TOKENS = new Set([
  'write',
  'edit',
  'create',
  'update',
  'delete',
  'remove',
  'grant',
  'send',
  'save',
  'assign',
  'revoke',
  'publish',
  'manage',
])

type QuickAction = {
  key: string
  label: string
  codes: string[]
}

type QuickGroup = {
  code: string
  label: string
  hint: string
  icon: string
  actions: QuickAction[]
}

function actionToken(code: string) {
  const parts = code.split(':').filter(Boolean)
  return (parts[parts.length - 1] ?? '').toLowerCase()
}

function looksView(code: string, label: string) {
  if (VIEW_TOKENS.has(actionToken(code))) return true
  return /查看|查询|只读|列表|读取/.test(label)
}

function looksEdit(code: string, label: string) {
  if (EDIT_TOKENS.has(actionToken(code))) return true
  return /编辑|新增|修改|删除|发布|授权|发送|维护|写入|调度|创建/.test(label)
}

function editLabel(
  codes: string[],
  labels: string[],
  t: (key: string) => string
) {
  const blob = `${codes.join(' ')} ${labels.join(' ')}`
  if (/send|broadcast|notice|通知|广播|调度/i.test(blob)) {
    return t('roles.actionBroadcast')
  }
  if (/publish|release|发布/i.test(blob)) return t('roles.actionPublish')
  return t('roles.actionEdit')
}

function groupIcon(group: PermissionGroup) {
  if (group.icon) return group.icon
  const blob = `${group.code} ${group.label}`.toLowerCase()
  if (/user|org|dept|position|组织|用户|部门/.test(blob)) return 'group'
  if (/dict|字典/.test(blob)) return 'menu_book'
  if (/notice|msg|notif|消息|通知/.test(blob)) return 'notifications_active'
  if (/audit|安全|审计/.test(blob)) return 'shield'
  if (/role|角色|权限/.test(blob)) return 'admin_panel_settings'
  return 'folder'
}

function bucketGroup(
  group: PermissionGroup,
  t: (key: string) => string
): QuickGroup {
  const view: string[] = []
  const edit: string[] = []
  const editLabels: string[] = []
  const rest: string[] = []
  for (const item of group.permissions) {
    const viewHit = looksView(item.code, item.label)
    const editHit = looksEdit(item.code, item.label)
    if (viewHit && !editHit) view.push(item.code)
    else if (editHit) {
      edit.push(item.code)
      editLabels.push(item.label)
    } else rest.push(item.code)
  }
  if (view.length === 0 && edit.length === 0) {
    if (rest.length <= 1) view.push(...rest)
    else {
      view.push(rest[0])
      edit.push(...rest.slice(1))
    }
  } else if (rest.length > 0) {
    if (view.length === 0) view.push(...rest)
    else edit.push(...rest)
  }
  const actions: QuickAction[] = []
  if (view.length > 0) {
    actions.push({ key: 'view', label: t('roles.actionView'), codes: view })
  }
  if (edit.length > 0) {
    actions.push({
      key: 'edit',
      label: editLabel(edit, editLabels, t),
      codes: edit,
    })
  }
  const hint =
    group.permissions
      .slice(0, 2)
      .map((item) => item.label)
      .join('、') || group.code
  return {
    code: group.code,
    label: group.label,
    hint,
    icon: groupIcon(group),
    actions,
  }
}

function seedQuickGroups(t: (key: string) => string): QuickGroup[] {
  return [
    {
      code: 'seed-users',
      label: t('roles.seedUsers'),
      hint: t('roles.seedUsersHint'),
      icon: 'group',
      actions: [
        {
          key: 'view',
          label: t('roles.actionView'),
          codes: ['user:list:read', 'dept:list:read', 'position:list:read'],
        },
      ],
    },
    {
      code: 'seed-roles',
      label: t('roles.seedRoles'),
      hint: t('roles.seedRolesHint'),
      icon: 'admin_panel_settings',
      actions: [
        {
          key: 'view',
          label: t('roles.actionView'),
          codes: ['role:list:read'],
        },
      ],
    },
    {
      code: 'seed-notice',
      label: t('roles.seedNotice'),
      hint: t('roles.seedNoticeHint'),
      icon: 'notifications_active',
      actions: [
        {
          key: 'view',
          label: t('roles.actionView'),
          codes: ['notification:inbox:read'],
        },
        {
          key: 'edit',
          label: t('roles.actionBroadcast'),
          codes: ['notification:send'],
        },
      ],
    },
  ]
}

const STUDIO_DIALOG = {
  className: 'max-w-[680px] border-0 bg-surface-container-lowest shadow-xl',
  headerClassName: 'border-b-0 px-6 pt-6 pb-4',
  bodyClassName: 'min-h-0 flex-1 px-6 py-4',
  footerClassName:
    'justify-between gap-3 rounded-b-xl border-t-0 bg-surface-container-lowest px-6 py-4',
}

const UNSAVED_DIALOG = {
  ...STUDIO_DIALOG,
  className: 'max-w-[480px] border-0 bg-surface-container-lowest shadow-xl',
}

function DeleteRoleDialog({
  role,
  pending,
  onClose,
  onConfirm,
}: {
  role: Role
  pending: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('roles.deleteTitle')}
      className={UNSAVED_DIALOG.className}
      headerClassName={UNSAVED_DIALOG.headerClassName}
      bodyClassName={UNSAVED_DIALOG.bodyClassName}
      footerClassName={UNSAVED_DIALOG.footerClassName}
      header={
        <div className='flex min-w-0 flex-col gap-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <MaterialIcon
              name='delete_forever'
              size={22}
              className='text-status-destructive'
            />
            <h2 className='font-headline-md tracking-tight text-on-surface'>
              {t('roles.deleteTitle')}
            </h2>
            <span className='rounded-full bg-status-destructive/10 px-2 py-0.5 font-label-sm text-status-destructive'>
              {t('roles.deleteBadge')}
            </span>
          </div>
          <p className='font-body-sm text-foreground-muted-light'>
            {t('roles.deleteHint')}
          </p>
        </div>
      }
      footer={
        <>
          <span className='flex items-center gap-1 font-label-sm text-foreground-muted-light'>
            <MaterialIcon name='info' size={16} />
            {t('roles.deleteEffect')}
          </span>
          <div className='flex items-center gap-2'>
            <Button variant='ghost' disabled={pending} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              className='bg-status-destructive px-5 text-on-primary hover:bg-status-destructive/90'
              isLoading={pending}
              onClick={onConfirm}
            >
              <MaterialIcon name='delete' size={18} />
              {t('roles.deleteConfirm')}
            </Button>
          </div>
        </>
      }
    >
      <div className='flex flex-col gap-3'>
        <div className='flex items-start gap-3 rounded-lg bg-status-destructive/5 p-4'>
          <span className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-container-lowest text-status-destructive shadow-xs'>
            <MaterialIcon name='warning' size={20} />
          </span>
          <div className='min-w-0 space-y-1'>
            <p className='font-body-md-medium text-on-surface'>
              {t('roles.deleteBody', { name: role.name, code: role.code })}
            </p>
            {role.members > 0 ? (
              <p className='font-body-sm text-status-warning'>
                {t('roles.deleteMembersWarn', { count: role.members })}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </Dialog>
  )
}

function UnsavedRoleDialog({
  open,
  onClose,
  onDiscard,
}: {
  open: boolean
  onClose: () => void
  onDiscard: () => void
}) {
  const { t } = useTranslation()
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('roles.unsavedTitle')}
      className={UNSAVED_DIALOG.className}
      headerClassName={UNSAVED_DIALOG.headerClassName}
      bodyClassName={UNSAVED_DIALOG.bodyClassName}
      footerClassName={UNSAVED_DIALOG.footerClassName}
      header={
        <div className='flex min-w-0 flex-col gap-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <MaterialIcon
              name='warning'
              size={22}
              className='text-status-warning'
            />
            <h2 className='font-headline-md tracking-tight text-on-surface'>
              {t('roles.unsavedTitle')}
            </h2>
            <span className='rounded-full bg-status-warning-bg-light px-2 py-0.5 font-label-sm text-status-warning dark:bg-status-warning-bg-dark'>
              {t('roles.unsavedBadge')}
            </span>
          </div>
          <p className='font-body-sm text-foreground-muted-light'>
            {t('roles.unsavedHint')}
          </p>
        </div>
      }
      footer={
        <>
          <span className='flex items-center gap-1 font-label-sm text-foreground-muted-light'>
            <MaterialIcon name='info' size={16} />
            {t('roles.unsavedEffect')}
          </span>
          <div className='flex items-center gap-2'>
            <Button variant='ghost' onClick={onClose}>
              {t('roles.unsavedStay')}
            </Button>
            <Button
              className='bg-primary px-5 text-on-primary'
              onClick={onDiscard}
            >
              <MaterialIcon name='swap_horiz' size={18} />
              {t('roles.unsavedDiscard')}
            </Button>
          </div>
        </>
      }
    >
      <div className='flex items-start gap-3 rounded-lg bg-status-warning-bg-light/80 p-4 dark:bg-status-warning-bg-dark/40'>
        <span className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-container-lowest text-status-warning shadow-xs'>
          <MaterialIcon name='edit_note' size={20} />
        </span>
        <div className='min-w-0 space-y-1'>
          <p className='font-body-md-medium text-on-surface'>
            {t('roles.unsaved')}
          </p>
          <p className='font-body-sm text-foreground-muted-light'>
            {t('roles.unsavedDetail')}
          </p>
        </div>
      </div>
    </Dialog>
  )
}

function CreateRoleDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void
  onSaved: (id?: string) => void
}) {
  const { t } = useTranslation()
  const catalog = useQuery({
    queryKey: ['permissions', 'catalog'],
    queryFn: rolesApi.permissions,
    retry: false,
  })
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [description, setDescription] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [selected, setSelected] = useState<string[]>([])
  const trimmedCode = code.trim()
  const codeOk = ROLE_CODE.test(trimmedCode)
  const quickGroups = useMemo(() => {
    const fromCatalog = (catalog.data ?? [])
      .map((group) => bucketGroup(group, t))
      .filter((group) => group.actions.length > 0)
    if (fromCatalog.length > 0) return fromCatalog
    if (catalog.isPending) return []
    return seedQuickGroups(t)
  }, [catalog.data, catalog.isPending, t])
  const toggles = quickGroups.flatMap((group) => group.actions)
  const checkedCount = toggles.filter((action) =>
    action.codes.every((item) => selected.includes(item))
  ).length
  function toggleCodes(codes: string[], on: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      for (const item of codes) {
        if (on) next.add(item)
        else next.delete(item)
      }
      return [...next]
    })
  }
  const save = useMutation({
    mutationFn: () =>
      rolesApi.save(
        {
          id: '',
          name: name.trim(),
          code: trimmedCode,
          description: description.trim(),
          members: 0,
          enabled,
          permissions: [...new Set(selected)],
          systemBuiltin: false,
        },
        false
      ),
    onSuccess: (result) => onSaved((result as { id?: string } | undefined)?.id),
    onError: () => toast.error(t('common.error')),
  })
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('roles.createTitle')}
      className={STUDIO_DIALOG.className}
      headerClassName={STUDIO_DIALOG.headerClassName}
      bodyClassName={STUDIO_DIALOG.bodyClassName}
      footerClassName={STUDIO_DIALOG.footerClassName}
      header={
        <div className='flex min-w-0 flex-col gap-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <MaterialIcon
              name='admin_panel_settings'
              size={22}
              className='text-secondary'
            />
            <h2 className='font-headline-md tracking-tight text-on-surface'>
              {t('roles.createTitle')}
            </h2>
            <span className='rounded-full bg-status-warning-bg-light px-2 py-0.5 font-label-sm text-status-warning dark:bg-status-warning-bg-dark'>
              {t('roles.builtinProtected')}
            </span>
          </div>
          <p className='font-body-sm text-foreground-muted-light'>
            {t('roles.createHint')}
          </p>
        </div>
      }
      footer={
        <>
          <span className='flex items-center gap-1 font-label-sm text-foreground-muted-light'>
            <MaterialIcon name='info' size={16} />
            {t('roles.createEffect')}
          </span>
          <div className='flex items-center gap-2'>
            <Button variant='ghost' onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              className='bg-primary px-5 text-on-primary'
              isLoading={save.isPending}
              disabled={!name.trim() || !codeOk}
              onClick={() => save.mutate()}
            >
              <MaterialIcon name='done' size={18} />
              {t('roles.createSubmit')}
            </Button>
          </div>
        </>
      }
    >
      <div className='flex flex-col gap-4'>
        <div className='grid gap-4 sm:grid-cols-2'>
          <div className='flex flex-col gap-2'>
            <Label className='font-label-md'>
              {t('roles.name')}
              <span className='text-status-destructive'> *</span>
            </Label>
            <Input
              value={name}
              maxLength={32}
              placeholder={t('roles.namePlaceholder')}
              onChange={(event) => setName(event.target.value)}
            />
            <div className='flex items-center justify-between font-label-sm text-foreground-muted-light'>
              <span>{t('roles.nameScope')}</span>
              <span className='font-code-sm'>
                {t('roles.nameCount', { count: name.length })}
              </span>
            </div>
          </div>
          <div className='flex flex-col gap-2'>
            <Label className='font-label-md'>
              {t('roles.code')}
              <span className='text-status-destructive'> *</span>
            </Label>
            <Input
              value={code}
              maxLength={64}
              className='font-code-sm tracking-wider uppercase'
              placeholder={t('roles.codePlaceholder')}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
            />
            <span
              className={cn(
                'font-label-sm',
                trimmedCode && !codeOk
                  ? 'text-status-destructive'
                  : 'text-status-warning'
              )}
            >
              {trimmedCode && !codeOk
                ? t('roles.codePattern')
                : t('roles.codeLockedWarn')}
            </span>
          </div>
        </div>
        <div className='flex flex-col gap-2'>
          <Label className='font-label-md'>{t('roles.description')}</Label>
          <Textarea
            value={description}
            maxLength={256}
            rows={2}
            className='min-h-0 resize-none'
            placeholder={t('roles.descPlaceholder')}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div className='flex items-start gap-2 rounded-lg bg-surface-container-low p-3'>
          <MaterialIcon
            name='verified_user'
            size={20}
            className='mt-0.5 text-secondary'
          />
          <div className='flex flex-1 flex-col gap-0.5'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <span className='font-body-md-medium'>
                {t('roles.scopeRuleTitle')}
              </span>
              <span className='font-label-sm font-medium text-secondary'>
                {t('roles.scopeRuleAccount')}
              </span>
            </div>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('roles.scopeRuleBody')}
            </p>
          </div>
        </div>
        <div className='flex flex-col gap-2'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <Label className='flex items-center gap-1.5 font-label-md'>
              <span>{t('roles.quickTitle')}</span>
              <span className='rounded bg-surface-container-high px-1.5 py-0.5 font-code-sm text-on-surface-variant dark:bg-surface-container'>
                {t('roles.quickCount', {
                  selected: checkedCount,
                  total: toggles.length,
                })}
              </span>
            </Label>
            <div className='flex items-center gap-2'>
              <button
                type='button'
                className='font-label-sm text-secondary hover:underline'
                onClick={() =>
                  setSelected([
                    ...new Set(toggles.flatMap((action) => action.codes)),
                  ])
                }
              >
                {t('roles.quickAll')}
              </button>
              <span className='font-label-sm text-outline-variant'>/</span>
              <button
                type='button'
                className='font-label-sm text-foreground-muted-light hover:text-on-surface'
                onClick={() => setSelected([])}
              >
                {t('roles.quickClear')}
              </button>
            </div>
          </div>
          {catalog.isPending && quickGroups.length === 0 ? (
            <p className='font-body-sm text-foreground-muted-light'>
              {t('roles.quickLoading')}
            </p>
          ) : (
            <div className='flex flex-col gap-1 rounded-xl bg-surface-container-low p-2'>
              {quickGroups.map((group) => (
                <div
                  key={group.code}
                  className='flex items-center justify-between gap-3 rounded-lg bg-surface-container-lowest p-2.5 shadow-xs'
                >
                  <div className='flex min-w-0 items-center gap-2'>
                    <MaterialIcon
                      name={group.icon}
                      size={18}
                      className='text-foreground-muted-light'
                    />
                    <div className='min-w-0'>
                      <div className='font-body-md-medium'>{group.label}</div>
                      <div className='truncate font-label-sm text-foreground-muted-light'>
                        {group.hint}
                      </div>
                    </div>
                  </div>
                  <div className='flex shrink-0 items-center gap-3'>
                    {group.actions.map((action) => {
                      const on = action.codes.every((item) =>
                        selected.includes(item)
                      )
                      return (
                        <label
                          key={action.key}
                          className='flex cursor-pointer items-center gap-1'
                        >
                          <Checkbox
                            checked={on}
                            className='data-[state=checked]:border-secondary data-[state=checked]:bg-secondary'
                            onCheckedChange={(value) =>
                              toggleCodes(action.codes, value === true)
                            }
                          />
                          <span
                            className={cn(
                              'font-label-sm',
                              on
                                ? 'text-on-surface'
                                : 'text-foreground-muted-light'
                            )}
                          >
                            {action.label}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className='flex items-center justify-between gap-3 rounded-lg bg-surface-container-lowest p-3 shadow-xs'>
          <div>
            <div className='font-body-md-medium'>
              {t('roles.initialStatus')}
            </div>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('roles.initialStatusHint')}
            </p>
          </div>
          <div className='flex items-center gap-2'>
            <Switch
              tone='secondary'
              checked={enabled}
              onCheckedChange={setEnabled}
            />
            <span className='font-body-sm'>
              {enabled ? t('roles.statusOn') : t('roles.statusOff')}
            </span>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
