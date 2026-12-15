import { useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import {
  dictGroupsApi,
  type DictGroup,
  type DictItem,
} from '@/api/dictionaries'
import { profileApi } from '@/api/system'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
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

export function DictionariesPage() {
  const { t } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const [keyword, setKeyword] = useState('')
  const allowed = canOpen('/system/dictionaries')
  const groupsQuery = useQuery({
    queryKey: ['dict-groups', keyword],
    queryFn: () => dictGroupsApi.list(keyword),
    enabled: allowed,
  })
  const [selectedId, setSelectedId] = useState<string>()
  const [groupForm, setGroupForm] = useState<DictGroup | 'new'>()
  const [itemForm, setItemForm] = useState<DictItem | 'new'>()
  const [removingGroup, setRemovingGroup] = useState<DictGroup>()
  const [removingItem, setRemovingItem] = useState<DictItem>()
  const [refreshOpen, setRefreshOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | 'enabled' | 'disabled'>('all')
  const groups = groupsQuery.data ?? []
  const selected = groups.find((item) => item.id === selectedId) ?? groups[0]
  const itemsQuery = useQuery({
    queryKey: ['dict-items', selected?.id],
    queryFn: () => dictGroupsApi.items(selected!.id),
    enabled: Boolean(selected?.id),
  })
  const { data: items } = itemsQuery
  const itemSource = useMemo(() => items ?? [], [items])
  const laidOut = useMemo(() => layoutItems(itemSource), [itemSource])
  const rows = useMemo(() => {
    return laidOut.filter(({ item }) => {
      if (filter === 'enabled') return item.status === 1
      if (filter === 'disabled') return item.status !== 1
      return true
    })
  }, [laidOut, filter])

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['dict-groups'] })
    void queryClient.invalidateQueries({ queryKey: ['dict-items'] })
  }

  if (authPending) return <PageStatus loading />
  if (!allowed) return <Forbidden />

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('dictionaries.title')}
        badge={<Badge>{t('dictionaries.badge')}</Badge>}
        description={t('dictionaries.subtitle')}
        actions={
          <>
            <RefreshButton
              spinning={groupsQuery.isFetching || itemsQuery.isFetching}
              label={t('common.refresh')}
              onClick={() => {
                void groupsQuery.refetch()
                void itemsQuery.refetch()
              }}
            />
            <Button variant='outline' onClick={() => setRefreshOpen(true)}>
              {t('dictionaries.refreshCache')}
            </Button>
            <Button onClick={() => setGroupForm('new')}>
              + {t('dictionaries.createGroup')}
            </Button>
          </>
        }
      />
      <div className='grid grid-cols-1 items-start gap-space-md lg:grid-cols-12'>
        <SurfaceCard className='p-space-md lg:col-span-4'>
          <h2 className='mb-3 font-headline-sm'>
            {t('dictionaries.groupList')}
            <span className='ml-2 font-label-sm text-foreground-muted-light'>
              {t('dictionaries.groupCount', { count: groups.length })}
            </span>
          </h2>
          <Input
            className='mb-3'
            value={keyword}
            placeholder={t('common.search')}
            onChange={(event) => setKeyword(event.target.value)}
          />
          <PageStatus
            loading={groupsQuery.isPending}
            error={Boolean(groupsQuery.error)}
            onRetry={() => void groupsQuery.refetch()}
          >
            <div className='flex flex-col gap-2'>
              {groups.length === 0 ? (
                <EmptyPanel
                  dense
                  title={t('common.empty')}
                  description={t('common.noResult')}
                />
              ) : null}
              {groups.map((group) => {
                const active = selected?.id === group.id
                const flat = group.maxLevel <= 1
                const builtin = Boolean(group.systemBuiltin)
                return (
                  <button
                    key={group.id}
                    type='button'
                    onClick={() => setSelectedId(group.id)}
                    className={cn(
                      'flex w-full flex-col gap-2 rounded-xl border px-3 py-3 text-left',
                      active
                        ? 'border-secondary bg-secondary-fixed/50'
                        : 'border-transparent hover:bg-surface-container-low'
                    )}
                  >
                    <div className='flex items-start justify-between gap-2'>
                      <div className='min-w-0'>
                        <div className='flex items-center gap-1.5'>
                          <span className='truncate font-body-md-medium'>
                            {group.groupName}
                          </span>
                          {active ? (
                            <MaterialIcon
                              name='check_circle'
                              size={16}
                              className='text-secondary'
                            />
                          ) : null}
                        </div>
                        <div className='truncate font-code-sm text-muted-foreground'>
                          {group.groupCode}
                        </div>
                      </div>
                      <div className='flex shrink-0 flex-col items-end gap-1'>
                        <Badge tone={builtin ? 'warning' : 'brand'}>
                          {builtin
                            ? t('dictionaries.typeSystem')
                            : t('dictionaries.typeCustom')}
                        </Badge>
                        <Badge
                          tone={group.status === 1 ? 'success' : 'default'}
                        >
                          {group.status === 1
                            ? t('common.enabled')
                            : t('common.disabled')}
                        </Badge>
                      </div>
                    </div>
                    <div className='flex items-center justify-between gap-2 font-label-sm text-muted-foreground'>
                      <span className='inline-flex items-center gap-1'>
                        <MaterialIcon
                          name={flat ? 'density_small' : 'account_tree'}
                          size={16}
                        />
                        {flat
                          ? t('dictionaries.flatLevel')
                          : t('dictionaries.treeLevel', {
                              level: group.maxLevel,
                            })}
                      </span>
                      <span>
                        {t('dictionaries.valueCount', {
                          count: group.itemCount ?? 0,
                        })}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </PageStatus>
        </SurfaceCard>
        {selected ? (
          <div className='space-y-space-md lg:col-span-8'>
            <SurfaceCard className='p-space-md'>
              <div className='flex flex-wrap items-start justify-between gap-3'>
                <div>
                  <h2 className='font-headline-sm'>{selected.groupName}</h2>
                  <p className='font-code-sm text-foreground-muted-light'>
                    {selected.groupCode}
                  </p>
                  {selected.remark ? (
                    <p className='mt-2 font-body-sm text-on-surface-variant'>
                      {selected.remark}
                    </p>
                  ) : null}
                </div>
                <div className='flex gap-2'>
                  {selected.systemBuiltin ? (
                    <span
                      className='inline-flex items-center gap-1 font-label-sm text-foreground-muted-light'
                      title={t('dictionaries.systemProtected')}
                    >
                      <MaterialIcon name='lock' size={16} />
                      {t('dictionaries.typeSystem')}
                    </span>
                  ) : (
                    <>
                      <Button
                        variant='outline'
                        size='sm'
                        onClick={() => setGroupForm(selected)}
                      >
                        {t('dictionaries.editGroup')}
                      </Button>
                      {selected.status === 1 ? (
                        <Button
                          variant='ghost'
                          size='sm'
                          className='text-status-warning'
                          onClick={() => setRemovingGroup(selected)}
                        >
                          {t('dictionaries.disableGroup')}
                        </Button>
                      ) : (
                        <Button
                          variant='ghost'
                          size='sm'
                          className='text-status-success'
                          onClick={() => setRemovingGroup(selected)}
                        >
                          {t('dictionaries.enableGroup')}
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
              <dl className='mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
                <Info
                  label={t('dictionaries.summaryCode')}
                  value={
                    <span className='inline-flex items-center gap-1'>
                      <span className='font-code-sm'>{selected.groupCode}</span>
                      <button
                        type='button'
                        className='text-muted-foreground hover:text-foreground'
                        title={t('dictionaries.copyCode')}
                        onClick={() => {
                          void navigator.clipboard
                            .writeText(selected.groupCode)
                            .then(() => toast.success(t('common.copied')))
                            .catch(() => toast.error(t('common.error')))
                        }}
                      >
                        <MaterialIcon name='content_copy' size={14} />
                      </button>
                    </span>
                  }
                />
                <Info
                  label={t('dictionaries.maxLevel')}
                  value={
                    selected.maxLevel <= 1
                      ? t('dictionaries.flatLevel')
                      : t('dictionaries.treeLevel', {
                          level: selected.maxLevel,
                        })
                  }
                />
                <Info
                  label={t('dictionaries.sort')}
                  value={String(selected.sortOrder)}
                />
                <Info
                  label={t('dictionaries.groupType')}
                  value={
                    <Badge tone={selected.systemBuiltin ? 'warning' : 'brand'}>
                      {selected.systemBuiltin
                        ? t('dictionaries.typeSystem')
                        : t('dictionaries.typeCustom')}
                    </Badge>
                  }
                />
              </dl>
            </SurfaceCard>
            <SurfaceCard className='p-space-md'>
              <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
                <h3 className='font-headline-sm'>{t('dictionaries.items')}</h3>
                <div className='flex flex-wrap gap-2'>
                  {(['all', 'enabled', 'disabled'] as const).map((key) => (
                    <Button
                      key={key}
                      size='sm'
                      variant={filter === key ? 'default' : 'outline'}
                      onClick={() => setFilter(key)}
                    >
                      {key === 'all'
                        ? t('common.all')
                        : key === 'enabled'
                          ? t('dictionaries.enabledOnly')
                          : t('dictionaries.disabledOnly')}
                    </Button>
                  ))}
                  <Button size='sm' onClick={() => setItemForm('new')}>
                    + {t('dictionaries.createItem')}
                  </Button>
                </div>
              </div>
              {itemsQuery.error ? (
                <PageStatus
                  error
                  onRetry={() => void itemsQuery.refetch()}
                />
              ) : (
                <ScrollTable
                  minWidth={880}
                  loading={
                    itemsQuery.isPending && itemsQuery.fetchStatus !== 'idle'
                  }
                  className='rounded-none border-0'
                >
                  <thead>
                    <tr>
                      <TableTh>{t('dictionaries.itemName')}</TableTh>
                      <TableTh>{t('dictionaries.itemCode')}</TableTh>
                      <TableTh>{t('dictionaries.itemValue')}</TableTh>
                      <TableTh>{t('dictionaries.parent')}</TableTh>
                      <TableTh>{t('dictionaries.sort')}</TableTh>
                      <TableTh>{t('common.status')}</TableTh>
                      <StickyActionTh>{t('common.actions')}</StickyActionTh>
                    </tr>
                  </thead>
                  <tbody>
                    {!(
                      itemsQuery.isPending && itemsQuery.fetchStatus !== 'idle'
                    ) && rows.length === 0 ? (
                      <tr>
                        <td colSpan={7}>
                          <EmptyPanel
                            dense
                            title={t('common.empty')}
                            description={t('common.noResult')}
                          />
                        </td>
                      </tr>
                    ) : null}
                    {!(
                      itemsQuery.isPending && itemsQuery.fetchStatus !== 'idle'
                    )
                      ? rows.map(({ item, depth }) => {
                      const parent = itemSource.find(
                        (row) => row.id === item.parentId
                      )
                      return (
                        <tr
                          key={item.id}
                          className='border-b border-border-light last:border-0'
                        >
                          <TableTd className='font-body-sm'>
                            <span
                              className={cn(
                                'inline-flex items-center gap-1',
                                depth === 1 && 'pl-4',
                                depth === 2 && 'pl-8',
                                depth >= 3 && 'pl-12'
                              )}
                            >
                              {depth > 0 ? (
                                <MaterialIcon
                                  name='subdirectory_arrow_right'
                                  size={14}
                                />
                              ) : null}
                              {item.itemLabel}
                            </span>
                          </TableTd>
                          <TableTd className='font-code-sm'>
                            {item.itemCode}
                          </TableTd>
                          <TableTd className='font-body-sm'>
                            {item.itemValue || t('common.dash')}
                          </TableTd>
                          <TableTd className='font-body-sm'>
                            {parent?.itemLabel || t('common.dash')}
                          </TableTd>
                          <TableTd className='font-body-sm'>
                            {item.sortOrder}
                          </TableTd>
                          <TableTd>
                            <Badge
                              tone={item.status === 1 ? 'success' : 'default'}
                            >
                              {item.status === 1
                                ? t('common.enabled')
                                : t('common.disabled')}
                            </Badge>
                          </TableTd>
                          <StickyActionTd>
                            <div className='flex gap-2'>
                              <button
                                type='button'
                                className='font-body-sm text-secondary'
                                onClick={() => setItemForm(item)}
                              >
                                {t('common.edit')}
                              </button>
                              <button
                                type='button'
                                className={cn(
                                  'font-body-sm',
                                  item.status === 1
                                    ? 'text-status-warning'
                                    : 'text-status-success'
                                )}
                                onClick={() => setRemovingItem(item)}
                              >
                                {item.status === 1
                                  ? t('dictionaries.disableItem')
                                  : t('dictionaries.enableItem')}
                              </button>
                            </div>
                          </StickyActionTd>
                        </tr>
                      )
                    })
                      : null}
                  </tbody>
                </ScrollTable>
              )}
            </SurfaceCard>
          </div>
        ) : (
          <SurfaceCard className='p-space-md lg:col-span-8'>
            <EmptyPanel
              title={t('common.empty')}
              description={t('common.noResult')}
            />
          </SurfaceCard>
        )}
      </div>

      {groupForm ? (
        <GroupForm
          existing={groupForm === 'new' ? undefined : groupForm}
          onClose={() => setGroupForm(undefined)}
          onSaved={() => {
            setGroupForm(undefined)
            invalidate()
          }}
        />
      ) : null}
      {itemForm && selected ? (
        <ItemForm
          group={selected}
          items={itemSource}
          existing={itemForm === 'new' ? undefined : itemForm}
          onClose={() => setItemForm(undefined)}
          onSaved={() => {
            setItemForm(undefined)
            invalidate()
          }}
        />
      ) : null}
      {removingGroup ? (
        <DeleteGroupDialog
          group={removingGroup}
          items={selected?.id === removingGroup.id ? itemSource : []}
          onClose={() => setRemovingGroup(undefined)}
          onDone={() => {
            setRemovingGroup(undefined)
            invalidate()
          }}
        />
      ) : null}
      {removingItem && selected ? (
        <DisposeItemDialog
          group={selected}
          item={removingItem}
          siblings={itemSource}
          onClose={() => setRemovingItem(undefined)}
          onDone={() => {
            setRemovingItem(undefined)
            invalidate()
          }}
        />
      ) : null}
      {refreshOpen ? (
        <RefreshCacheDialog
          groups={groups}
          selected={selected}
          onClose={() => setRefreshOpen(false)}
        />
      ) : null}
    </div>
  )
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className='flex flex-col gap-1'>
      <dt className='font-label-sm text-foreground-muted-light'>{label}</dt>
      <dd className='font-body-sm'>{value}</dd>
    </div>
  )
}

function DeleteGroupDialog({
  group,
  items,
  onClose,
  onDone,
}: {
  group: DictGroup
  items: DictItem[]
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useTranslation()
  const [verify, setVerify] = useState('')
  const [reason, setReason] = useState('')
  const itemCount = group.itemCount ?? items.length
  const hasItems = itemCount > 0
  const codeMatched = verify.trim() === group.groupCode
  const samples = items
    .slice(0, 2)
    .map((item) => item.itemLabel)
    .join('」、「')
  const ticket = useMemo(() => {
    const stamp = new Date()
    const y = stamp.getFullYear()
    const m = String(stamp.getMonth() + 1).padStart(2, '0')
    const d = String(stamp.getDate()).padStart(2, '0')
    return `#DICT-DEL-${y}${m}${d}`
  }, [])
  const profileQuery = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.get(),
    staleTime: 60_000,
  })
  const operatorName =
    profileQuery.data?.nickname || profileQuery.data?.username || t('brand')
  const operatorRole = profileQuery.data?.roleCodes?.[0] || 'OPERATOR'
  const operatorIp = profileQuery.data?.lastLoginIp || '—'
  const nextStatus = group.status === 1 ? 0 : 1
  const disableGroup = useMutation({
    mutationFn: () =>
      dictGroupsApi.update(group.id, {
        groupCode: group.groupCode,
        groupName: group.groupName,
        maxLevel: group.maxLevel,
        remark: group.remark,
        sortOrder: group.sortOrder,
        status: nextStatus,
      }),
    onSuccess: () => {
      toast.success(
        nextStatus === 0
          ? t('dictionaries.deleteGroupDisabledOk')
          : t('dictionaries.groupEnabledOk')
      )
      onDone()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  const pending = disableGroup.isPending
  return (
    <Dialog
      open
      onClose={onClose}
      title={
        nextStatus === 0
          ? t('dictionaries.disableGroupTitle')
          : t('dictionaries.enableGroupTitle')
      }
      className='max-w-[610px] overflow-hidden border-0 bg-surface-container-lowest shadow-2xl'
      headerClassName='border-b-0 bg-surface-container-lowest px-space-lg pb-space-md pt-space-lg'
      bodyClassName='max-h-[78vh] px-space-lg py-space-sm'
      footerClassName='mt-space-sm flex-col items-stretch gap-space-sm border-t-0 bg-surface-container-low/70 px-space-lg py-space-md'
      header={
        <div className='flex min-w-0 items-center gap-space-md pr-2'>
          <div
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-xl',
              nextStatus === 0
                ? 'bg-status-warning-bg-light text-status-warning'
                : 'bg-status-success-bg-light text-status-success'
            )}
          >
            <MaterialIcon
              name={nextStatus === 0 ? 'visibility_off' : 'visibility'}
              size={26}
            />
          </div>
          <div className='flex min-w-0 flex-col'>
            <div className='flex flex-wrap items-center gap-space-sm'>
              <h2 className='font-headline-md tracking-tight text-on-surface'>
                {nextStatus === 0
                  ? t('dictionaries.disableGroupTitle')
                  : t('dictionaries.enableGroupTitle')}
              </h2>
              <span className='inline-flex items-center gap-1 rounded bg-secondary-fixed px-2 py-0.5 font-label-sm font-semibold text-on-secondary-fixed'>
                <MaterialIcon name='policy' size={13} />
                {t('dictionaries.disableOnlyPolicy')}
              </span>
            </div>
            <p className='mt-0.5 font-body-sm text-on-surface-variant'>
              {nextStatus === 0
                ? t('dictionaries.disableGroupHint')
                : t('dictionaries.enableGroupHint')}
            </p>
          </div>
        </div>
      }
      footer={
        <>
          <div className='flex items-center justify-between gap-2 font-code-sm text-on-surface-variant'>
            <div className='flex min-w-0 items-center gap-1.5 truncate'>
              <MaterialIcon name='fingerprint' size={15} />
              <span className='truncate'>
                {operatorName} ({operatorRole}) | IP: {operatorIp}
              </span>
            </div>
            <span className='shrink-0 rounded bg-surface-container px-1.5 py-0.5'>
              {ticket}
            </span>
          </div>
          <div className='flex items-center justify-between gap-space-sm pt-space-xs'>
            <Button
              variant='outline'
              className='h-9 bg-transparent'
              disabled={pending}
              onClick={onClose}
            >
              {t('common.cancel')}
            </Button>
            <Button
              className={cn(
                'h-9 px-4',
                nextStatus === 0
                  ? 'bg-status-warning text-white hover:opacity-90'
                  : 'bg-status-success text-white hover:opacity-90'
              )}
              disabled={pending || Boolean(group.systemBuiltin)}
              isLoading={disableGroup.isPending}
              onClick={() => disableGroup.mutate()}
            >
              <MaterialIcon
                name={nextStatus === 0 ? 'visibility_off' : 'visibility'}
                size={17}
              />
              {nextStatus === 0
                ? t('dictionaries.deleteGroupDisable')
                : t('dictionaries.enableGroup')}
            </Button>
          </div>
        </>
      }
    >
      <div className='flex flex-col gap-space-md'>
        <div className='flex flex-col gap-space-sm rounded-xl bg-surface-container-low p-space-md'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='flex flex-wrap items-center gap-2'>
              <span className='font-headline-sm text-on-surface'>
                {group.groupName}
              </span>
              <div className='inline-flex items-center gap-1.5 rounded bg-surface-container-lowest px-2 py-0.5 font-code-sm text-secondary shadow-xs'>
                <span>{group.groupCode}</span>
                <button
                  type='button'
                  className='text-on-surface-variant hover:text-secondary'
                  title={t('dictionaries.copyCode')}
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(group.groupCode)
                      .then(() => toast.success(t('common.copied')))
                      .catch(() => toast.error(t('common.error')))
                  }}
                >
                  <MaterialIcon name='content_copy' size={14} />
                </button>
              </div>
            </div>
            <span className='rounded bg-surface-container-high px-2 py-0.5 font-label-sm text-on-surface'>
              {group.systemBuiltin
                ? t('dictionaries.deleteGroupCoreTag')
                : t('dictionaries.deleteGroupCustomTag')}
            </span>
          </div>
          <div className='mt-1 grid grid-cols-1 gap-space-sm sm:grid-cols-3'>
            <div className='flex flex-col rounded-lg bg-surface-container-lowest p-2.5'>
              <span className='font-label-sm text-on-surface-variant'>
                {t('dictionaries.deleteGroupItemCount')}
              </span>
              <span
                className={cn(
                  'mt-0.5 font-headline-sm',
                  hasItems ? 'text-status-destructive' : 'text-on-surface'
                )}
              >
                {t('dictionaries.deleteGroupItemActive', { count: itemCount })}
              </span>
            </div>
            <div className='flex flex-col rounded-lg bg-surface-container-lowest p-2.5'>
              <span className='font-label-sm text-on-surface-variant'>
                {t('dictionaries.deleteGroupDepth')}
              </span>
              <span className='mt-0.5 font-headline-sm text-on-surface'>
                {group.maxLevel <= 1
                  ? t('dictionaries.deleteGroupFlat')
                  : t('dictionaries.deleteGroupTree', {
                      level: group.maxLevel,
                    })}
              </span>
            </div>
            <div className='flex flex-col rounded-lg bg-surface-container-lowest p-2.5'>
              <span className='font-label-sm text-on-surface-variant'>
                {t('dictionaries.deleteGroupRefs')}
              </span>
              <span className='mt-0.5 font-headline-sm text-secondary'>
                {t('dictionaries.deleteGroupRefsValue')}
              </span>
            </div>
          </div>
        </div>

        <div className='flex flex-col gap-2.5'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <span className='font-label-sm font-semibold tracking-wider text-on-surface uppercase'>
              {t('dictionaries.deleteGroupImpactTitle')}
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-1 font-code-sm',
                hasItems ? 'text-status-destructive' : 'text-status-success'
              )}
            >
              <MaterialIcon
                name={hasItems ? 'block' : 'check_circle'}
                size={14}
              />
              {hasItems
                ? t('dictionaries.deleteGroupBlocked')
                : t('dictionaries.deleteGroupClear')}
            </span>
          </div>
          <div className='flex flex-col gap-2'>
            {hasItems ? (
              <div className='flex items-start gap-2.5 rounded-lg bg-status-destructive-bg-light/60 p-3'>
                <div className='mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-status-destructive text-white'>
                  <MaterialIcon name='close' size={14} />
                </div>
                <div className='flex flex-col'>
                  <span className='font-body-md-medium text-status-destructive'>
                    {t('dictionaries.deleteGroupBlockTitle', {
                      count: itemCount,
                    })}
                  </span>
                  <span className='mt-0.5 font-body-sm leading-relaxed text-on-surface-variant'>
                    {t('dictionaries.deleteGroupBlockBody', {
                      samples: samples || group.groupName,
                    })}
                  </span>
                </div>
              </div>
            ) : null}
            <div className='flex items-start gap-2.5 rounded-lg bg-status-warning-bg-light/70 p-3'>
              <div className='mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-status-warning text-white'>
                <MaterialIcon name='priority_high' size={14} />
              </div>
              <div className='flex flex-col'>
                <span className='font-body-md-medium text-on-surface'>
                  {t('dictionaries.deleteGroupWarnTitle')}
                </span>
                <span className='mt-0.5 font-body-sm leading-relaxed text-on-surface-variant'>
                  {t('dictionaries.deleteGroupWarnBody')}
                </span>
              </div>
            </div>
            <div className='flex items-start gap-2.5 rounded-lg bg-status-info-bg-light/80 p-3'>
              <div className='mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-status-info text-white'>
                <MaterialIcon name='lightbulb' size={14} />
              </div>
              <div className='flex flex-col'>
                <span className='font-body-md-medium text-secondary'>
                  {t('dictionaries.deleteGroupAdviceTitle')}
                </span>
                <span className='mt-0.5 font-body-sm leading-relaxed text-on-surface-variant'>
                  {t('dictionaries.deleteGroupAdviceBody')}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className='flex flex-col gap-space-sm pt-space-xs'>
          <div className='flex flex-col gap-2'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <Label className='font-label-sm font-medium text-on-surface'>
                {t('dictionaries.deleteGroupVerifyLabel')}{' '}
                <span className='font-code-sm font-bold text-status-destructive'>
                  {group.groupCode}
                </span>
              </Label>
              <span
                className={cn(
                  'inline-flex items-center gap-1 font-label-sm',
                  codeMatched
                    ? 'text-status-success'
                    : verify.trim()
                      ? 'text-status-destructive'
                      : 'text-on-surface-variant'
                )}
              >
                <MaterialIcon
                  name={
                    codeMatched ? 'check' : verify.trim() ? 'error' : 'lock'
                  }
                  size={14}
                />
                {codeMatched
                  ? t('dictionaries.deleteGroupVerifyOk')
                  : verify.trim()
                    ? t('dictionaries.deleteGroupVerifyBad')
                    : t('dictionaries.deleteGroupVerifyWait')}
              </span>
            </div>
            <div className='relative flex items-center'>
              <Input
                value={verify}
                autoComplete='off'
                placeholder={t('dictionaries.deleteGroupVerifyPlaceholder', {
                  code: group.groupCode,
                })}
                className='h-10 bg-transparent pr-10 font-code-sm'
                onChange={(event) => setVerify(event.target.value)}
              />
              <MaterialIcon
                name='verified_user'
                size={18}
                className={cn(
                  'pointer-events-none absolute right-3',
                  codeMatched
                    ? 'text-status-success'
                    : 'text-on-surface-variant/40'
                )}
              />
            </div>
          </div>
          <div className='flex flex-col gap-2'>
            <Label className='font-label-sm font-medium text-on-surface'>
              {t('dictionaries.deleteGroupReason')}
              <span className='text-status-destructive'> *</span>
            </Label>
            <Select value={reason || undefined} onValueChange={setReason}>
              <SelectTrigger className='h-10 w-full bg-transparent'>
                <SelectValue
                  placeholder={t('dictionaries.deleteGroupReasonPlaceholder')}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='deprecated'>
                  {t('dictionaries.deleteGroupReasonDeprecated')}
                </SelectItem>
                <SelectItem value='misconfigured'>
                  {t('dictionaries.deleteGroupReasonMisconfig')}
                </SelectItem>
                <SelectItem value='consolidated'>
                  {t('dictionaries.deleteGroupReasonLegacy')}
                </SelectItem>
                <SelectItem value='compliance'>
                  {t('dictionaries.deleteGroupReasonCompliance')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </Dialog>
  )
}

function DisposeItemDialog({
  group,
  item,
  siblings,
  onClose,
  onDone,
}: {
  group: DictGroup
  item: DictItem
  siblings: DictItem[]
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useTranslation()
  const nextStatus = item.status === 1 ? 0 : 1
  const [migrate, setMigrate] = useState(false)
  const [migrateTo, setMigrateTo] = useState('')
  const [evict, setEvict] = useState(true)
  const [audit, setAudit] = useState(true)
  const alternatives = siblings.filter((row) => row.id !== item.id)
  const ticket = useMemo(() => {
    const n = String(Math.floor(10000 + Math.random() * 90000))
    return `#ITEM-DIS-${n}`
  }, [])
  const profileQuery = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.get(),
    staleTime: 60_000,
  })
  const operatorRole = profileQuery.data?.roleCodes?.[0] || 'OPERATOR'
  const dispose = useMutation({
    mutationFn: async () => {
      await dictGroupsApi.updateItem(group.id, item.id, {
        itemCode: item.itemCode,
        itemLabel: item.itemLabel,
        itemValue: item.itemValue,
        parentId: item.parentId,
        remark: item.remark,
        sortOrder: item.sortOrder,
        status: nextStatus,
      })
      if (evict) {
        await dictGroupsApi.refreshCache({
          scope: 'single',
          groupCode: group.groupCode,
          publishMq: true,
        })
      }
    },
    onSuccess: () => {
      toast.success(
        nextStatus === 0
          ? t('dictionaries.disposeItemDisabledOk')
          : t('dictionaries.itemEnabledOk')
      )
      if (migrate && nextStatus === 0) {
        toast.info(t('dictionaries.disposeItemMigrateUnavailable'))
      }
      if (audit) {
        // 审计由后端操作日志承接；勾选仅作安全留痕确认
      }
      onDone()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  return (
    <Dialog
      open
      onClose={onClose}
      title={
        nextStatus === 0
          ? t('dictionaries.disposeItemTitle')
          : t('dictionaries.enableItemTitle')
      }
      className='max-w-[580px] overflow-hidden border-0 bg-surface-container-lowest shadow-2xl'
      headerClassName='border-b-0 px-space-lg pb-space-sm pt-space-lg'
      bodyClassName='max-h-[75vh] px-space-lg py-space-sm'
      footerClassName='justify-between gap-3 border-t-0 bg-surface-container-lowest px-space-lg py-space-md'
      header={
        <div className='flex min-w-0 items-center gap-space-md pr-2'>
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-full',
              nextStatus === 0
                ? 'bg-status-warning-bg-light'
                : 'bg-status-success-bg-light'
            )}
          >
            <MaterialIcon
              name={nextStatus === 0 ? 'gpp_maybe' : 'check_circle'}
              size={24}
              className={
                nextStatus === 0 ? 'text-status-warning' : 'text-status-success'
              }
            />
          </div>
          <div className='flex min-w-0 flex-col'>
            <span className='font-headline-sm font-semibold tracking-tight text-on-surface'>
              {nextStatus === 0
                ? t('dictionaries.disposeItemTitle')
                : t('dictionaries.enableItemTitle')}
            </span>
            <span className='font-body-sm text-on-surface-variant'>
              {nextStatus === 0
                ? t('dictionaries.disposeItemDisableOnlyHint')
                : t('dictionaries.enableItemHint')}
            </span>
          </div>
        </div>
      }
      footer={
        <>
          <div className='flex flex-col'>
            <span className='font-code-sm text-on-surface-variant'>
              操作人: {operatorRole}
            </span>
            <span className='font-code-sm text-secondary'>{ticket}</span>
          </div>
          <div className='flex items-center gap-space-sm'>
            <Button
              variant='outline'
              className='h-9 bg-transparent'
              disabled={dispose.isPending}
              onClick={onClose}
            >
              {t('common.cancel')}
            </Button>
            <Button
              className={cn(
                'h-9 px-space-lg shadow-sm',
                nextStatus === 0
                  ? 'bg-status-warning text-white hover:opacity-90'
                  : 'bg-status-success text-white hover:opacity-90'
              )}
              disabled={dispose.isPending}
              isLoading={dispose.isPending}
              onClick={() => dispose.mutate()}
            >
              <MaterialIcon
                name={dispose.isPending ? 'refresh' : 'verified_user'}
                size={18}
                className={dispose.isPending ? 'animate-spin' : undefined}
              />
              {dispose.isPending
                ? t('dictionaries.disposeItemRunning')
                : nextStatus === 0
                  ? t('dictionaries.disposeItemConfirmDisable')
                  : t('dictionaries.enableItem')}
            </Button>
          </div>
        </>
      }
    >
      <div className='flex flex-col gap-space-md'>
        <div className='flex flex-col gap-space-sm rounded-lg bg-surface-container-low p-space-md'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='flex flex-wrap items-center gap-2'>
              <span className='font-label-md font-semibold text-on-surface'>
                {item.itemLabel}
              </span>
              <span className='rounded bg-surface-container px-1.5 py-0.5 font-code-sm text-on-surface-variant'>
                {item.itemCode} (值: {item.itemValue || item.itemCode})
              </span>
            </div>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-0.5 font-label-sm font-medium',
                item.status === 1
                  ? 'bg-status-success-bg-light text-status-success'
                  : 'bg-surface-container text-on-surface-variant'
              )}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  item.status === 1
                    ? 'bg-status-success'
                    : 'bg-on-surface-variant'
                )}
              />
              {item.status === 1
                ? t('dictionaries.disposeItemActive')
                : t('dictionaries.disposeItemDisabled')}
            </span>
          </div>
          <div className='grid grid-cols-1 gap-space-sm pt-1 sm:grid-cols-2'>
            <div className='flex flex-col'>
              <span className='font-label-sm text-on-surface-variant'>
                {t('dictionaries.disposeItemGroup')}
              </span>
              <span className='font-body-sm font-medium text-on-surface'>
                {group.groupName} ({group.groupCode})
              </span>
            </div>
            <div className='flex flex-col'>
              <span className='font-label-sm text-on-surface-variant'>
                {t('dictionaries.disposeItemLinked')}
              </span>
              <span className='font-body-sm font-semibold text-status-warning'>
                {t('dictionaries.disposeItemLinkedValue')}
              </span>
            </div>
            <div className='flex flex-col'>
              <span className='font-label-sm text-on-surface-variant'>
                {t('dictionaries.disposeItemFreq')}
              </span>
              <span className='font-body-sm text-on-surface'>
                {t('dictionaries.disposeItemFreqValue')}
              </span>
            </div>
            <div className='flex flex-col'>
              <span className='font-label-sm text-on-surface-variant'>
                {t('dictionaries.disposeItemRecent')}
              </span>
              <span className='font-code-sm text-on-surface'>
                {t('dictionaries.disposeItemRecentValue')}
              </span>
            </div>
          </div>
        </div>

        <div className='flex flex-col gap-space-xs rounded-lg bg-surface-container-high/50 p-space-sm'>
          <div className='flex items-center justify-between gap-2'>
            <span className='font-label-md font-semibold text-on-surface'>
              {nextStatus === 0
                ? t('dictionaries.disposeItemDisable')
                : t('dictionaries.enableItem')}
            </span>
            <span className='rounded bg-secondary-fixed px-1.5 font-label-sm font-medium text-on-secondary-fixed'>
              {t('dictionaries.disableOnlyPolicy')}
            </span>
          </div>
          <p className='font-body-sm leading-relaxed text-on-surface-variant'>
            {nextStatus === 0
              ? t('dictionaries.disposeItemDisableHint')
              : t('dictionaries.enableItemHint')}
          </p>
        </div>

        <div className='flex flex-col gap-space-sm rounded-lg bg-surface-container-low p-space-md'>
          {nextStatus === 0 ? (
            <>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <span className='inline-flex items-center gap-1.5 font-label-sm font-semibold text-on-surface'>
                  <MaterialIcon
                    name='alt_route'
                    size={16}
                    className='text-secondary'
                  />
                  {t('dictionaries.disposeItemMigrateTitle')}
                </span>
                <label className='inline-flex cursor-pointer items-center gap-1.5'>
                  <Checkbox
                    checked={migrate}
                    onCheckedChange={(checked) => setMigrate(checked === true)}
                  />
                  <span className='font-label-sm text-on-surface-variant'>
                    {t('dictionaries.disposeItemMigrateToggle')}
                  </span>
                </label>
              </div>
              <div
                className={cn(
                  'flex flex-col gap-1 transition-opacity',
                  migrate ? 'opacity-100' : 'pointer-events-none opacity-60'
                )}
              >
                <span className='font-body-sm text-on-surface-variant'>
                  {t('dictionaries.disposeItemMigrateTo')}
                </span>
                <Select
                  value={migrateTo || undefined}
                  onValueChange={setMigrateTo}
                  disabled={!migrate}
                >
                  <SelectTrigger className='h-9 w-full bg-transparent'>
                    <SelectValue
                      placeholder={
                        alternatives[0]
                          ? `${alternatives[0].itemLabel} (${alternatives[0].itemCode})`
                          : t('common.dash')
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {alternatives.map((row) => (
                      <SelectItem key={row.id} value={row.id}>
                        {row.itemLabel} ({row.itemCode}
                        {row.itemValue ? ` - ${row.itemValue}` : ''})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : null}
          <div className='flex flex-col gap-2 pt-1'>
            <label className='flex cursor-pointer items-start gap-2'>
              <Checkbox
                className='mt-0.5'
                checked={evict}
                onCheckedChange={(checked) => setEvict(checked === true)}
              />
              <div className='flex flex-col'>
                <span className='font-label-sm font-medium text-on-surface'>
                  {t('dictionaries.disposeItemEvict')}
                </span>
                <span className='font-body-sm text-on-surface-variant'>
                  {t('dictionaries.disposeItemEvictHint')}
                </span>
              </div>
            </label>
            <label className='flex cursor-pointer items-start gap-2'>
              <Checkbox
                className='mt-0.5'
                checked={audit}
                onCheckedChange={(checked) => setAudit(checked === true)}
              />
              <div className='flex flex-col'>
                <span className='font-label-sm font-medium text-on-surface'>
                  {t('dictionaries.disposeItemAudit')}
                </span>
                <span className='font-body-sm text-on-surface-variant'>
                  {t('dictionaries.disposeItemAuditHint')}
                </span>
              </div>
            </label>
          </div>
        </div>
      </div>
    </Dialog>
  )
}

function GroupForm({
  existing,
  onClose,
  onSaved,
}: {
  existing?: DictGroup
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const initial = {
    code: existing?.groupCode ?? '',
    name: existing?.groupName ?? '',
    maxLevel: existing?.maxLevel ?? 1,
    remark: existing?.remark ?? '',
    sortOrder: existing?.sortOrder ?? 10,
    enabled: existing ? existing.status === 1 : true,
    cachePolicy: 'redis' as const,
  }
  const [code, setCode] = useState(initial.code)
  const [name, setName] = useState(initial.name)
  const [maxLevel, setMaxLevel] = useState(initial.maxLevel)
  const [remark, setRemark] = useState(initial.remark)
  const [sortOrder, setSortOrder] = useState(initial.sortOrder)
  const [enabled, setEnabled] = useState(initial.enabled)
  const [cachePolicy, setCachePolicy] = useState<'redis' | 'local' | 'none'>(
    initial.cachePolicy
  )
  const codeOk = /^[a-z][a-z0-9_]{1,63}$/.test(code.trim())
  const nameOk = name.trim().length > 0 && name.trim().length <= 50
  const save = useMutation({
    mutationFn: () => {
      const input = {
        groupCode: code.trim(),
        groupName: name.trim(),
        maxLevel,
        remark: remark.trim() || undefined,
        sortOrder: clampSort(sortOrder),
        status: enabled ? 1 : 0,
      }
      return existing
        ? dictGroupsApi.update(existing.id, input)
        : dictGroupsApi.create(input)
    },
    onSuccess: onSaved,
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  function resetForm() {
    setCode(initial.code)
    setName(initial.name)
    setMaxLevel(initial.maxLevel)
    setRemark(initial.remark)
    setSortOrder(initial.sortOrder)
    setEnabled(initial.enabled)
    setCachePolicy(initial.cachePolicy)
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={
        existing
          ? t('dictionaries.editGroupTitle')
          : t('dictionaries.createGroupTitle')
      }
      className='relative max-w-[640px] overflow-hidden border-0 bg-surface-container-lowest shadow-xl'
      headerClassName='border-b-0 px-space-lg pb-space-sm pt-[calc(theme(spacing.space-lg)+0.25rem)]'
      bodyClassName='max-h-[737px] px-space-lg py-space-md'
      footerClassName='justify-between gap-3 border-t-0 bg-surface-container-low px-space-lg py-space-md shadow-xs'
      header={
        <div className='flex min-w-0 items-start gap-space-sm'>
          <div className='absolute inset-x-0 top-0 h-1 bg-secondary' />
          <div className='mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-container text-secondary'>
            <MaterialIcon name='library_add' size={20} />
          </div>
          <div className='flex min-w-0 flex-col'>
            <h2 className='font-headline-md leading-tight text-on-surface'>
              {existing
                ? t('dictionaries.editGroupTitle')
                : t('dictionaries.createGroupTitle')}
            </h2>
            <p className='mt-1 font-body-sm text-on-surface-variant'>
              {t('dictionaries.createGroupHint')}
            </p>
          </div>
        </div>
      }
      footer={
        <>
          <button
            type='button'
            className='inline-flex h-9 items-center gap-1.5 rounded-lg px-3 font-label-md text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface'
            onClick={resetForm}
          >
            <MaterialIcon name='restart_alt' size={16} />
            {t('dictionaries.resetForm')}
          </button>
          <div className='flex items-center gap-space-sm'>
            <Button
              variant='outline'
              className='h-9 bg-transparent shadow-none'
              onClick={onClose}
            >
              {t('common.cancel')}
            </Button>
            <Button
              className='h-9 bg-secondary px-space-lg text-on-secondary hover:bg-secondary-container'
              disabled={!codeOk || !nameOk}
              isLoading={save.isPending}
              onClick={() => save.mutate()}
            >
              <MaterialIcon name='check_circle' size={18} />
              {existing
                ? t('dictionaries.confirmSaveGroup')
                : t('dictionaries.confirmCreateGroup')}
            </Button>
          </div>
        </>
      }
    >
      <div className='flex flex-col gap-space-md'>
        <div className='grid grid-cols-1 gap-space-md md:grid-cols-2'>
          <div className='flex flex-col gap-2'>
            <div className='flex items-center justify-between'>
              <Label className='font-label-sm text-on-surface'>
                {t('dictionaries.groupCodeLabel')}
                <span className='font-headline-sm leading-none text-status-destructive'>
                  {' '}
                  *
                </span>
              </Label>
              <span className='font-code-sm text-[11px] text-on-surface-variant'>
                {t('dictionaries.groupCodeUnique')}
              </span>
            </div>
            <Input
              value={code}
              disabled={Boolean(existing)}
              placeholder={t('dictionaries.groupCodePlaceholder')}
              className='h-9 bg-transparent font-code-sm shadow-none'
              onChange={(event) =>
                setCode(
                  event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '')
                )
              }
            />
            <p className='text-[12px] leading-tight text-on-surface-variant'>
              {t('dictionaries.groupCodeHint')}
            </p>
          </div>
          <div className='flex flex-col gap-2'>
            <div className='flex items-center justify-between'>
              <Label className='font-label-sm text-on-surface'>
                {t('dictionaries.groupNameLabel')}
                <span className='font-headline-sm leading-none text-status-destructive'>
                  {' '}
                  *
                </span>
              </Label>
              <span className='font-code-sm text-[11px] text-on-surface-variant'>
                {name.length} / 50
              </span>
            </div>
            <Input
              value={name}
              maxLength={50}
              placeholder={t('dictionaries.groupNamePlaceholder')}
              className='h-9 bg-transparent shadow-none'
              onChange={(event) => setName(event.target.value)}
            />
            <p className='text-[12px] leading-tight text-on-surface-variant'>
              {t('dictionaries.groupNameHint')}
            </p>
          </div>
        </div>

        <div className='flex flex-col gap-2'>
          <div className='flex items-center justify-between'>
            <Label className='font-label-sm text-on-surface'>
              {t('dictionaries.depthLimit')}
              <span className='font-headline-sm leading-none text-status-destructive'>
                {' '}
                *
              </span>
            </Label>
            <span className='rounded bg-surface-container px-2 py-0.5 font-label-sm text-[11px] text-secondary'>
              {t('dictionaries.depthSafety')}
            </span>
          </div>
          <div className='grid grid-cols-1 gap-2.5 pt-0.5 sm:grid-cols-3'>
            {(
              [
                {
                  level: 1,
                  title: t('dictionaries.depth1'),
                  badge: t('dictionaries.depth1Badge'),
                },
                {
                  level: 2,
                  title: t('dictionaries.depth2'),
                  hint: t('dictionaries.depth2Hint'),
                },
                {
                  level: 3,
                  title: t('dictionaries.depth3'),
                  hint: t('dictionaries.depth3Hint'),
                },
              ] as const
            ).map((option) => {
              const active = maxLevel === option.level
              return (
                <button
                  key={option.level}
                  type='button'
                  onClick={() => setMaxLevel(option.level)}
                  className={cn(
                    'relative flex flex-col rounded-lg p-2.5 text-left shadow-xs transition-all',
                    active
                      ? 'bg-surface-container'
                      : 'bg-surface-subtle-light hover:bg-surface-container-low'
                  )}
                >
                  <div className='flex items-center justify-between gap-2'>
                    <span
                      className={cn(
                        'font-body-md-medium',
                        active ? 'text-on-surface' : 'text-on-surface-variant'
                      )}
                    >
                      {option.title}
                    </span>
                    <span
                      className={cn(
                        'flex size-4 items-center justify-center rounded-full',
                        active
                          ? 'bg-secondary text-on-secondary'
                          : 'bg-surface-container-high'
                      )}
                    >
                      {active ? <MaterialIcon name='check' size={13} /> : null}
                    </span>
                  </div>
                  <div className='mt-2 flex items-center gap-1'>
                    {'badge' in option ? (
                      <span className='rounded bg-status-success-bg-light px-1.5 py-0.5 font-label-sm text-[10px] text-status-success'>
                        {option.badge}
                      </span>
                    ) : (
                      <span className='text-[11px] text-on-surface-variant'>
                        {option.hint}
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
          <p className='text-[12px] text-on-surface-variant'>
            {t('dictionaries.depthHint')}
          </p>
        </div>

        <div className='grid grid-cols-1 items-center gap-space-md md:grid-cols-2'>
          <div className='flex flex-col gap-2'>
            <Label className='font-label-sm text-on-surface'>
              {t('dictionaries.sortWeight')}
            </Label>
            <div className='relative flex items-center'>
              <Input
                type='number'
                min={0}
                max={9999}
                value={String(sortOrder)}
                className='h-9 bg-transparent pr-10 font-code-sm shadow-none'
                onChange={(event) =>
                  setSortOrder(clampSort(Number(event.target.value)))
                }
              />
              <span className='pointer-events-none absolute right-2.5 font-code-sm text-[12px] text-on-surface-variant'>
                ASC
              </span>
            </div>
            <p className='text-[12px] text-on-surface-variant'>
              {t('dictionaries.sortWeightHint')}
            </p>
          </div>
          <div className='flex flex-col gap-2'>
            <span className='font-label-sm text-on-surface'>
              {t('dictionaries.initialStatus')}
            </span>
            <div className='flex h-9 items-center justify-between rounded-lg bg-surface-subtle-light px-3'>
              <div className='flex items-center gap-2'>
                <span
                  className={cn(
                    'size-2.5 rounded-full',
                    enabled
                      ? 'animate-pulse bg-status-success'
                      : 'bg-on-surface-variant'
                  )}
                />
                <span className='font-body-md-medium text-on-surface'>
                  {enabled
                    ? t('dictionaries.statusActive')
                    : t('dictionaries.statusDraft')}
                </span>
              </div>
              <Switch
                tone='secondary'
                checked={enabled}
                onCheckedChange={setEnabled}
              />
            </div>
            <p className='text-[12px] text-on-surface-variant'>
              {t('dictionaries.statusHint')}
            </p>
          </div>
        </div>

        <div className='flex flex-col gap-2'>
          <div className='flex items-center justify-between'>
            <Label className='font-label-sm text-on-surface'>
              {t('dictionaries.cachePolicy')}
            </Label>
            <span className='inline-flex items-center gap-1 rounded bg-status-info-bg-light px-2 py-0.5 font-label-sm text-[11px] text-status-info'>
              <MaterialIcon name='bolt' size={13} />
              {t('dictionaries.cacheBusReady')}
            </span>
          </div>
          <Select
            value={cachePolicy}
            onValueChange={(value) =>
              setCachePolicy(value as 'redis' | 'local' | 'none')
            }
          >
            <SelectTrigger className='h-9 w-full bg-transparent shadow-none'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='redis'>
                {t('dictionaries.cacheRedis')}
              </SelectItem>
              <SelectItem value='local'>
                {t('dictionaries.cacheLocal')}
              </SelectItem>
              <SelectItem value='none'>
                {t('dictionaries.cacheNone')}
              </SelectItem>
            </SelectContent>
          </Select>
          <div className='flex items-center gap-2 rounded-lg bg-surface-container-low p-2 text-[12px] text-on-surface-variant'>
            <MaterialIcon name='info' size={16} className='text-secondary' />
            <span>{t('dictionaries.cachePolicyHint')}</span>
          </div>
        </div>

        <div className='flex flex-col gap-2'>
          <div className='flex items-center justify-between'>
            <Label className='font-label-sm text-on-surface'>
              {t('dictionaries.groupRemarkLabel')}
            </Label>
            <span className='font-code-sm text-[11px] text-on-surface-variant'>
              {t('dictionaries.groupRemarkOptional')}
            </span>
          </div>
          <Textarea
            value={remark}
            rows={2}
            className='min-h-0 resize-none bg-transparent shadow-none'
            placeholder={t('dictionaries.groupRemarkPlaceholder')}
            onChange={(event) => setRemark(event.target.value)}
          />
        </div>
      </div>
    </Dialog>
  )
}

function RefreshCacheDialog({
  groups,
  selected,
  onClose,
}: {
  groups: DictGroup[]
  selected?: DictGroup
  onClose: () => void
}) {
  const { t } = useTranslation()
  const persistedSelected =
    selected && /^\d+$/.test(selected.id) ? selected : undefined
  const [scope, setScope] = useState<'single' | 'all'>(
    persistedSelected ? 'single' : 'all'
  )
  const [publishMq, setPublishMq] = useState(true)
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle')
  const profileQuery = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.get(),
    staleTime: 60_000,
  })
  const totalItems = groups.reduce(
    (sum, group) => sum + (group.itemCount ?? 0),
    0
  )
  const ticket = useMemo(() => {
    const stamp = new Date()
    const y = stamp.getFullYear()
    const m = String(stamp.getMonth() + 1).padStart(2, '0')
    const d = String(stamp.getDate()).padStart(2, '0')
    return `#CACHE-SYNC-${y}${m}${d}`
  }, [])
  const operatorName =
    profileQuery.data?.nickname || profileQuery.data?.username || t('brand')
  const operatorRole = profileQuery.data?.roleCodes?.[0] || 'OPERATOR'
  const operatorIp = profileQuery.data?.lastLoginIp || '—'
  const approxSize =
    persistedSelected && (persistedSelected.itemCount ?? 0) > 0
      ? `${Math.max(0.4, (persistedSelected.itemCount ?? 0) * 0.24).toFixed(1)} KB`
      : '0.4 KB'
  const refresh = useMutation({
    mutationFn: () =>
      dictGroupsApi.refreshCache({
        scope: scope === 'single' && persistedSelected ? 'single' : 'all',
        groupCode:
          scope === 'single' && persistedSelected
            ? persistedSelected.groupCode
            : undefined,
        publishMq,
      }),
    onSuccess: () => {
      setPhase('done')
      toast.success(t('dictionaries.refreshDone'))
      window.setTimeout(() => onClose(), 900)
    },
    onError: (error: Error) => {
      setPhase('idle')
      toast.error(error.message || t('common.error'))
    },
  })
  function runRefresh() {
    if (scope === 'single' && !persistedSelected) {
      toast.error(t('dictionaries.refreshScopeSingleEmpty'))
      return
    }
    setPhase('running')
    refresh.mutate()
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('dictionaries.refreshModalTitle')}
      className='max-w-[650px] overflow-hidden border-0 bg-surface-container-lowest shadow-xl'
      headerClassName='border-b-0 bg-surface-container-lowest px-space-lg pt-space-lg pb-space-md'
      bodyClassName='max-h-[768px] px-space-lg py-space-sm'
      footerClassName='mt-space-sm justify-between gap-3 border-t-0 bg-surface-container-low px-space-lg py-space-md'
      header={
        <div className='flex min-w-0 items-start gap-3.5 pr-4'>
          <div className='relative flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary-fixed text-secondary shadow-xs'>
            <MaterialIcon name='cached' size={24} />
            <span className='absolute -top-1 -right-1 flex size-3'>
              <span className='absolute inline-flex size-full animate-ping rounded-full bg-secondary opacity-75' />
              <span className='relative inline-flex size-3 rounded-full bg-secondary' />
            </span>
          </div>
          <div className='flex min-w-0 flex-col'>
            <div className='flex flex-wrap items-center gap-2'>
              <h2 className='font-headline-md text-on-surface'>
                {t('dictionaries.refreshModalTitle')}
              </h2>
              <span className='rounded bg-surface-container-high px-2 py-0.5 font-code-sm text-on-surface-variant'>
                {t('dictionaries.refreshModalBadge')}
              </span>
            </div>
            <p className='mt-1 font-body-sm leading-snug text-on-surface-variant'>
              {t('dictionaries.refreshModalHint')}
            </p>
          </div>
        </div>
      }
      footer={
        <>
          <button
            type='button'
            className='inline-flex items-center gap-1 font-label-sm text-secondary hover:underline'
            onClick={() =>
              toast.info(t('dictionaries.refreshMonitorUnavailable'))
            }
          >
            <MaterialIcon name='monitoring' size={16} />
            {t('dictionaries.refreshMonitor')}
          </button>
          <div className='flex items-center gap-2.5'>
            <Button
              variant='outline'
              className='h-9 bg-transparent shadow-none'
              onClick={onClose}
            >
              {t('common.cancel')}
            </Button>
            <Button
              className={cn(
                'h-9 px-4',
                phase === 'done'
                  ? 'bg-status-success text-white hover:bg-status-success'
                  : 'bg-secondary text-on-secondary hover:opacity-90'
              )}
              disabled={phase === 'running' || refresh.isPending}
              isLoading={phase === 'running' || refresh.isPending}
              onClick={runRefresh}
            >
              <MaterialIcon
                name={phase === 'done' ? 'check_circle' : 'cached'}
                size={18}
                className={phase === 'running' ? 'animate-spin' : undefined}
              />
              {phase === 'running'
                ? t('dictionaries.refreshRunning')
                : phase === 'done'
                  ? t('dictionaries.refreshDone')
                  : t('dictionaries.refreshConfirm')}
            </Button>
          </div>
        </>
      }
    >
      <div className='flex flex-col gap-space-md'>
        <div className='flex flex-col gap-2'>
          <div className='flex items-center justify-between'>
            <label className='flex items-center gap-1.5 font-headline-sm text-on-surface'>
              <span>{t('dictionaries.refreshScopeTitle')}</span>
              <span className='font-body-sm text-status-destructive'>*</span>
            </label>
            <span className='font-code-sm text-on-surface-variant'>
              {t('dictionaries.refreshScopeResolver')}
            </span>
          </div>
          <div className='flex flex-col gap-2.5'>
            <button
              type='button'
              disabled={!persistedSelected}
              onClick={() => persistedSelected && setScope('single')}
              className={cn(
                'relative flex flex-col rounded-lg p-3.5 text-left transition-all',
                !persistedSelected && 'cursor-not-allowed opacity-60',
                scope === 'single'
                  ? 'bg-surface-container-low'
                  : 'bg-surface-subtle-light hover:bg-surface-container-low'
              )}
            >
              <div className='flex items-start justify-between gap-3'>
                <div className='flex items-center gap-2.5'>
                  <span
                    className={cn(
                      'flex size-4 items-center justify-center rounded-full border',
                      scope === 'single'
                        ? 'border-secondary bg-secondary'
                        : 'border-outline-variant'
                    )}
                  >
                    {scope === 'single' ? (
                      <span className='size-1.5 rounded-full bg-on-secondary' />
                    ) : null}
                  </span>
                  <span className='font-body-md-medium text-on-surface'>
                    {persistedSelected
                      ? t('dictionaries.refreshScopeSingle', {
                          code: persistedSelected.groupCode,
                          name: persistedSelected.groupName,
                        })
                      : t('dictionaries.refreshScopeSingleEmpty')}
                  </span>
                </div>
                <span className='shrink-0 rounded-full bg-status-success-bg-light px-2 py-0.5 font-label-sm text-status-success'>
                  {t('dictionaries.refreshScopeSingleBadge')}
                </span>
              </div>
              {persistedSelected ? (
                <div className='mt-2 flex flex-wrap items-center gap-3 pl-7 font-code-sm text-on-surface-variant'>
                  <span className='rounded bg-surface-container-lowest px-2 py-0.5 text-secondary'>
                    {t('dictionaries.refreshScopeKey', {
                      code: persistedSelected.groupCode,
                    })}
                  </span>
                  <span>
                    •{' '}
                    {t('dictionaries.refreshScopeItems', {
                      count: persistedSelected.itemCount ?? 0,
                    })}
                  </span>
                  <span>
                    • {t('dictionaries.refreshScopeSize', { size: approxSize })}
                  </span>
                </div>
              ) : null}
            </button>
            <button
              type='button'
              onClick={() => setScope('all')}
              className={cn(
                'relative flex flex-col rounded-lg p-3.5 text-left transition-all',
                scope === 'all'
                  ? 'bg-surface-container-low'
                  : 'bg-surface-subtle-light hover:bg-surface-container-low'
              )}
            >
              <div className='flex items-start justify-between gap-3'>
                <div className='flex items-center gap-2.5'>
                  <span
                    className={cn(
                      'flex size-4 items-center justify-center rounded-full border',
                      scope === 'all'
                        ? 'border-secondary bg-secondary'
                        : 'border-outline-variant'
                    )}
                  >
                    {scope === 'all' ? (
                      <span className='size-1.5 rounded-full bg-on-secondary' />
                    ) : null}
                  </span>
                  <span className='font-body-md-medium text-on-surface'>
                    {t('dictionaries.refreshScopeAll', {
                      count: groups.length,
                    })}
                  </span>
                </div>
                <span className='inline-flex shrink-0 items-center gap-1 rounded-full bg-status-warning-bg-light px-2 py-0.5 font-label-sm text-status-warning'>
                  <MaterialIcon name='warning' size={14} />
                  {t('dictionaries.refreshScopeAllBadge')}
                </span>
              </div>
              <div className='mt-2 flex flex-wrap items-center gap-2 pl-7 font-code-sm text-on-surface-variant'>
                <span>
                  {t('dictionaries.refreshScopeAllImpact', {
                    groups: groups.length,
                    items: totalItems,
                  })}
                </span>
                <span>• {t('dictionaries.refreshScopeBroadcast')}</span>
                {[
                  'Gateway',
                  'User-Service',
                  'Process-Engine',
                  'Notify-Service',
                ].map((name) => (
                  <span
                    key={name}
                    className='rounded bg-surface-container-lowest px-1.5 py-0.5 font-code-sm text-on-surface'
                  >
                    {name}
                  </span>
                ))}
              </div>
            </button>
          </div>
        </div>

        <div className='flex flex-col gap-2'>
          <div className='flex items-center justify-between'>
            <span className='inline-flex items-center gap-1.5 font-label-md text-on-surface'>
              <MaterialIcon
                name='memory'
                size={16}
                className='text-secondary'
              />
              {t('dictionaries.refreshNodesTitle')}
            </span>
            <span className='inline-flex items-center gap-1 font-code-sm text-status-success'>
              <span className='inline-block size-1.5 rounded-full bg-status-success' />
              {t('dictionaries.refreshClusterOk')}
            </span>
          </div>
          <div className='grid grid-cols-1 gap-2.5 sm:grid-cols-3'>
            <div className='flex flex-col justify-between rounded-lg bg-surface-container-low p-3'>
              <div className='flex items-center justify-between'>
                <span className='font-label-sm font-semibold text-on-surface'>
                  Redis-Master-01
                </span>
                <span className='size-2 rounded-full bg-status-success' />
              </div>
              <span className='mt-1 font-code-sm text-on-surface-variant'>
                10.20.4.11:6379
              </span>
              <div className='mt-2 flex items-center justify-between pt-2 font-label-sm'>
                <span className='font-medium text-status-success'>
                  {t('dictionaries.refreshNodeNormal')}
                </span>
                <span className='font-code-sm text-on-surface-variant'>
                  RTT: 0.8ms
                </span>
              </div>
            </div>
            <div className='flex flex-col justify-between rounded-lg bg-surface-container-low p-3'>
              <div className='flex items-center justify-between'>
                <span className='font-label-sm font-semibold text-on-surface'>
                  Redis-Replica-02
                </span>
                <span className='size-2 rounded-full bg-status-success' />
              </div>
              <span className='mt-1 font-code-sm text-on-surface-variant'>
                10.20.4.12:6379
              </span>
              <div className='mt-2 flex items-center justify-between pt-2 font-label-sm'>
                <span className='font-medium text-status-success'>
                  {t('dictionaries.refreshNodeNormal')}
                </span>
                <span className='font-code-sm text-on-surface-variant'>
                  RTT: 0.9ms
                </span>
              </div>
            </div>
            <div className='flex flex-col justify-between rounded-lg bg-surface-container-low p-3'>
              <div className='flex items-center justify-between'>
                <span className='font-label-sm font-semibold text-on-surface'>
                  L1 缓存 (Caffeine)
                </span>
                <span className='size-2 rounded-full bg-secondary' />
              </div>
              <span className='mt-1 font-code-sm text-on-surface-variant'>
                {t('dictionaries.refreshNodeLocal')}
              </span>
              <div className='mt-2 flex items-center justify-between pt-2 font-label-sm'>
                <span className='font-medium text-secondary'>
                  {t('dictionaries.refreshNodeReady')}
                </span>
                <span className='font-code-sm text-on-surface-variant'>
                  {t('dictionaries.refreshNodeSynced')}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className='flex flex-col gap-2.5 rounded-lg bg-surface-container-low p-3.5'>
          <div className='flex items-start gap-2.5'>
            <MaterialIcon
              name='verified_user'
              size={20}
              className='mt-0.5 shrink-0 text-secondary'
            />
            <div className='flex flex-col'>
              <span className='font-body-md-medium text-on-surface'>
                {t('dictionaries.refreshStrategyTitle')}
              </span>
              <p className='mt-0.5 font-body-sm leading-relaxed text-on-surface-variant'>
                {t('dictionaries.refreshStrategyBody')}
              </p>
            </div>
          </div>
          <div className='mt-1 flex items-center gap-2 pt-2.5 pl-7'>
            <Checkbox
              id='dict-refresh-mq'
              checked={publishMq}
              onCheckedChange={(checked) => setPublishMq(checked === true)}
            />
            <label
              htmlFor='dict-refresh-mq'
              className='cursor-pointer font-body-sm text-on-surface select-none'
            >
              {t('dictionaries.refreshMq')}{' '}
              <span className='text-on-surface-variant'>
                {t('dictionaries.refreshMqHint')}
              </span>
            </label>
          </div>
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-subtle-light px-3 py-2 font-code-sm text-on-surface-variant'>
          <div className='flex flex-wrap items-center gap-2'>
            <MaterialIcon name='shield' size={16} />
            <span>
              {t('dictionaries.refreshOperator', {
                name: operatorName,
                role: operatorRole,
              })}
            </span>
            <span>|</span>
            <span>IP: {operatorIp}</span>
          </div>
          <span className='font-medium text-on-surface'>
            {t('dictionaries.refreshTicket', { ticket })}
          </span>
        </div>
      </div>
    </Dialog>
  )
}

function ItemForm({
  group,
  items,
  existing,
  onClose,
  onSaved,
}: {
  group: DictGroup
  items: DictItem[]
  existing?: DictItem
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const [label, setLabel] = useState(existing?.itemLabel ?? '')
  const [code, setCode] = useState(existing?.itemCode ?? '')
  const [value, setValue] = useState(existing?.itemValue ?? '')
  const [parentId, setParentId] = useState(existing?.parentId ?? '')
  const [remark, setRemark] = useState(existing?.remark ?? '')
  const [sortOrder, setSortOrder] = useState(existing?.sortOrder ?? 0)
  const [enabled, setEnabled] = useState(
    existing ? existing.status === 1 : true
  )
  const [preview, setPreview] = useState(false)
  const options = parentOptions(items, existing, group.maxLevel)
  const byId = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  )
  const blocked = useMemo(
    () => descendantIds(existing?.id, items),
    [existing?.id, items]
  )
  const parent = parentId ? byId.get(parentId) : undefined
  const currentDepth = parent ? levelOf(parent, byId) + 1 : 1
  const span = existing ? subtreeSpan(existing.id, childrenIndex(items)) : 1
  const topologyOk =
    (!parentId || Boolean(parent)) &&
    parentId !== existing?.id &&
    !blocked.has(parentId) &&
    currentDepth + span - 1 <= group.maxLevel
  const chain = parentId ? ancestorChain(parentId, byId) : []
  const save = useMutation({
    mutationFn: () => {
      const toRoot = !parentId
      const input = {
        itemCode: code.trim(),
        itemLabel: label.trim(),
        itemValue: value.trim() || undefined,
        parentId: toRoot ? undefined : parentId,
        remark: remark.trim() || undefined,
        sortOrder,
        status: enabled ? 1 : 0,
        moveToRoot: existing && toRoot ? true : undefined,
      }
      return existing
        ? dictGroupsApi.updateItem(group.id, existing.id, input)
        : dictGroupsApi.createItem(group.id, input)
    },
    onSuccess: onSaved,
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  function stepSort(delta: number) {
    setSortOrder((current) => clampSort(current + delta))
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('dictionaries.itemModalTitle')}
      className='max-w-[680px] border-0 bg-surface-container-lowest shadow-xl'
      headerClassName='border-b-0 px-6 pt-6 pb-4'
      bodyClassName='min-h-0 flex-1 px-6 py-4'
      footerClassName='justify-between gap-3 border-t-0 bg-surface-container-lowest px-6 py-4'
      header={
        <div className='flex min-w-0 flex-col gap-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <MaterialIcon
              name='format_list_bulleted'
              size={22}
              className='text-secondary'
            />
            <h2 className='font-headline-md tracking-tight text-on-surface'>
              {t('dictionaries.itemModalTitle')}
            </h2>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='font-body-sm text-foreground-muted-light'>
              {t('dictionaries.groupBelongs')}
            </span>
            <span className='rounded bg-surface-container px-2 py-0.5 font-code-sm font-medium text-on-surface'>
              {group.groupName} ({group.groupCode})
            </span>
          </div>
        </div>
      }
      footer={
        <>
          <button
            type='button'
            className='inline-flex items-center gap-1.5 font-body-md-medium text-secondary hover:text-on-secondary-fixed-variant'
            onClick={() => setPreview((open) => !open)}
          >
            <MaterialIcon name='account_tree' size={18} />
            {t('dictionaries.previewTree')}
          </button>
          <div className='flex items-center gap-2'>
            <Button variant='ghost' onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              className='bg-primary px-5 text-on-primary'
              disabled={
                !code.trim() || !label.trim() || !value.trim() || !topologyOk
              }
              isLoading={save.isPending}
              onClick={() => save.mutate()}
            >
              <MaterialIcon name='save' size={18} />
              {t('dictionaries.saveItem')}
            </Button>
          </div>
        </>
      }
    >
      <div className='flex flex-col gap-4'>
        <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-container-low p-3'>
          <div className='flex items-center gap-3'>
            <div className='flex flex-col'>
              <span className='font-label-sm text-foreground-muted-light'>
                {t('dictionaries.groupCode')}
              </span>
              <span className='font-code-sm font-semibold'>
                {group.groupCode}
              </span>
            </div>
            <div className='h-6 w-px bg-border-light/60' />
            <div className='flex flex-col'>
              <span className='font-label-sm text-foreground-muted-light'>
                {t('dictionaries.levelConstraint')}
              </span>
              <span className='font-body-sm font-medium text-secondary'>
                {t('dictionaries.levelRule', { level: group.maxLevel })}
              </span>
            </div>
          </div>
          <span className='rounded bg-status-success-bg-light px-2 py-0.5 font-label-sm text-status-success dark:bg-status-success-bg-dark'>
            {t('dictionaries.cycleActive')}
          </span>
        </div>
        <div className='grid gap-4 sm:grid-cols-2'>
          <Field
            required
            label={t('dictionaries.itemNameField')}
            hint={t('dictionaries.itemNameHint')}
          >
            <Input
              value={label}
              placeholder={t('dictionaries.itemNamePlaceholder')}
              onChange={(event) => setLabel(event.target.value)}
            />
          </Field>
          <Field
            required
            label={t('dictionaries.itemCodeField')}
            hint={t('dictionaries.itemCodeHint')}
          >
            <Input
              value={code}
              disabled={Boolean(existing)}
              placeholder={t('dictionaries.itemCodePlaceholder')}
              className='font-code-sm tracking-wider uppercase'
              onChange={(event) => setCode(event.target.value.toUpperCase())}
            />
          </Field>
          <Field
            required
            label={t('dictionaries.itemValueField')}
            hint={t('dictionaries.itemValueHint')}
          >
            <Input
              value={value}
              placeholder={t('dictionaries.itemValuePlaceholder')}
              className='font-code-sm'
              onChange={(event) => setValue(event.target.value)}
            />
          </Field>
          <Field
            required
            label={t('dictionaries.sortField')}
            hint={t('dictionaries.sortHint')}
          >
            <div className='flex items-center gap-1'>
              <Input
                type='number'
                min={0}
                max={9999}
                value={String(sortOrder)}
                className='font-code-sm'
                onChange={(event) =>
                  setSortOrder(clampSort(Number(event.target.value)))
                }
              />
              <div className='flex flex-col gap-0.5'>
                <button
                  type='button'
                  className='rounded bg-surface-container-low p-1 leading-none text-foreground-muted-light hover:bg-surface-container hover:text-on-surface'
                  onClick={() => stepSort(1)}
                >
                  <MaterialIcon name='expand_less' size={14} />
                </button>
                <button
                  type='button'
                  className='rounded bg-surface-container-low p-1 leading-none text-foreground-muted-light hover:bg-surface-container hover:text-on-surface'
                  onClick={() => stepSort(-1)}
                >
                  <MaterialIcon name='expand_more' size={14} />
                </button>
              </div>
            </div>
          </Field>
        </div>
        <div className='flex flex-col gap-2'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <Label className='font-label-md'>
              {t('dictionaries.parentField')}
            </Label>
            <span className='flex items-center gap-1 font-label-sm text-secondary'>
              <MaterialIcon name='rule' size={14} />
              {t('dictionaries.parentRule')}
            </span>
          </div>
          <Select
            value={parentId || '__root__'}
            onValueChange={(next) =>
              setParentId(next === '__root__' ? '' : next)
            }
          >
            <SelectTrigger className='w-full bg-transparent'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='__root__'>
                {t('dictionaries.rootOption')}
              </SelectItem>
              {options.map(({ item, depth, disabled }) => (
                <SelectItem key={item.id} value={item.id} disabled={disabled}>
                  {disabled
                    ? t('dictionaries.parentCapped', {
                        label: item.itemLabel,
                        code: item.itemCode,
                        level: group.maxLevel,
                      })
                    : t('dictionaries.parentDepth', {
                        label: item.itemLabel,
                        code: item.itemCode,
                        depth,
                      })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {topologyOk ? (
            <div className='flex items-center gap-2 rounded bg-status-success-bg-light/80 px-2 py-2 font-body-sm text-status-success dark:bg-status-success-bg-dark'>
              <MaterialIcon name='check_circle' size={16} />
              <span>
                {t('dictionaries.topologyOk', { depth: currentDepth })}
              </span>
            </div>
          ) : (
            <div className='flex items-center gap-2 rounded bg-status-destructive-bg-light px-2 py-2 font-body-sm text-status-destructive dark:bg-status-destructive-bg-dark'>
              <MaterialIcon name='error' size={16} />
              <span>{t('dictionaries.topologyBad')}</span>
            </div>
          )}
        </div>
        {preview ? (
          <div className='rounded-xl bg-surface-container-lowest p-3 shadow-xs'>
            <div className='flex items-center justify-between border-b border-border-light/60 pb-2'>
              <div className='flex items-center gap-1.5'>
                <MaterialIcon
                  name='account_tree'
                  size={18}
                  className='text-secondary'
                />
                <span className='font-headline-sm'>
                  {t('dictionaries.previewTitle')}
                </span>
              </div>
              <button
                type='button'
                className='text-foreground-muted-light hover:text-on-surface'
                onClick={() => setPreview(false)}
              >
                <MaterialIcon name='close' size={18} />
              </button>
            </div>
            <div className='flex flex-col gap-2 py-2 font-code-sm'>
              <div className='flex items-center gap-1 text-on-surface-variant'>
                <MaterialIcon
                  name='folder_open'
                  size={16}
                  className='text-secondary'
                />
                <span>
                  {group.groupCode} ({group.groupName})
                </span>
              </div>
              <div className='ml-2 flex flex-col gap-2 border-l-2 border-border-light pl-3'>
                {chain.map((node) => (
                  <div
                    key={node.id}
                    className='flex items-center gap-1 text-on-surface'
                  >
                    <MaterialIcon
                      name='arrow_right'
                      size={16}
                      className='text-foreground-muted-light'
                    />
                    <span>
                      {node.itemCode} (
                      {t('dictionaries.previewDepth', {
                        depth: levelOf(node, byId),
                      })}
                      )
                    </span>
                  </div>
                ))}
                <div className='flex items-center justify-between gap-2 rounded bg-secondary-fixed/60 px-2 py-1 font-medium text-on-secondary-fixed'>
                  <span>
                    {code.trim() || '—'} ({t('dictionaries.previewCurrent')} ·{' '}
                    {t('dictionaries.previewDepth', { depth: currentDepth })})
                  </span>
                  <span className='rounded bg-surface-container-lowest px-1 text-[10px]'>
                    {topologyOk
                      ? t('dictionaries.previewValid')
                      : t('dictionaries.topologyBad')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : null}
        <div className='flex items-center justify-between gap-3 rounded-lg bg-surface-container-lowest p-3 shadow-xs'>
          <div>
            <div className='font-body-md-medium'>
              {t('dictionaries.itemStatus')}
            </div>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('dictionaries.itemStatusHint')}
            </p>
          </div>
          <div className='flex items-center gap-2'>
            <Switch
              tone='secondary'
              checked={enabled}
              onCheckedChange={setEnabled}
            />
            <span className='font-body-sm'>
              {enabled
                ? t('dictionaries.itemStatusOn')
                : t('dictionaries.itemStatusOff')}
            </span>
          </div>
        </div>
        <Field label={t('dictionaries.remarkScene')}>
          <Textarea
            value={remark}
            rows={2}
            className='min-h-0 resize-none'
            placeholder={t('dictionaries.remarkPlaceholder')}
            onChange={(event) => setRemark(event.target.value)}
          />
        </Field>
      </div>
    </Dialog>
  )
}

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string
  hint?: string
  required?: boolean
  children: ReactNode
}) {
  return (
    <div className='flex flex-col gap-2'>
      <Label className='font-label-md'>
        {label}
        {required ? <span className='text-status-destructive'> *</span> : null}
      </Label>
      {children}
      {hint ? (
        <span className='font-label-sm text-foreground-muted-light'>
          {hint}
        </span>
      ) : null}
    </div>
  )
}

function clampSort(value: number) {
  if (!Number.isFinite(value)) return 0
  return Math.min(9999, Math.max(0, Math.trunc(value)))
}

function ancestorChain(parentId: string, byId: Map<string, DictItem>) {
  const chain: DictItem[] = []
  let cursor: string | undefined = parentId || undefined
  const seen = new Set<string>()
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor)
    const node = byId.get(cursor)
    if (!node) break
    chain.push(node)
    cursor = node.parentId || undefined
  }
  return chain.reverse()
}

function parentOptions(
  items: DictItem[],
  existing: DictItem | undefined,
  maxLevel: number
) {
  const blocked = descendantIds(existing?.id, items)
  const children = childrenIndex(items)
  const byId = new Map(items.map((item) => [item.id, item]))
  const span = existing ? subtreeSpan(existing.id, children) : 1
  return items
    .filter((item) => item.id !== existing?.id && !blocked.has(item.id))
    .map((item) => {
      const depth = levelOf(item, byId)
      return {
        item,
        depth,
        disabled: depth + span > maxLevel,
      }
    })
}

function childrenIndex(items: DictItem[]) {
  const children = new Map<string, string[]>()
  for (const item of items) {
    if (!item.parentId) continue
    const list = children.get(item.parentId) ?? []
    list.push(item.id)
    children.set(item.parentId, list)
  }
  return children
}

function descendantIds(rootId: string | undefined, items: DictItem[]) {
  if (!rootId) return new Set<string>()
  const children = childrenIndex(items)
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

function subtreeSpan(id: string, children: Map<string, string[]>) {
  let span = 1
  for (const child of children.get(id) ?? []) {
    span = Math.max(span, 1 + subtreeSpan(child, children))
  }
  return span
}

function levelOf(item: DictItem, byId: Map<string, DictItem>) {
  if (item.itemLevel && item.itemLevel > 0) return item.itemLevel
  let level = 1
  let cursor = item.parentId
  const seen = new Set<string>([item.id])
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor)
    const parent = byId.get(cursor)
    if (!parent) break
    level += 1
    cursor = parent.parentId
  }
  return level
}

function layoutItems(items: DictItem[]) {
  const ids = new Set(items.map((item) => item.id))
  const children = new Map<string, DictItem[]>()
  const roots: DictItem[] = []
  const sorted = items
    .slice()
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.itemLabel.localeCompare(b.itemLabel)
    )
  for (const item of sorted) {
    if (item.parentId && ids.has(item.parentId)) {
      const list = children.get(item.parentId) ?? []
      list.push(item)
      children.set(item.parentId, list)
    } else {
      roots.push(item)
    }
  }
  const rows: { item: DictItem; depth: number }[] = []
  const walk = (nodes: DictItem[], depth: number) => {
    for (const node of nodes) {
      rows.push({ item: node, depth })
      walk(children.get(node.id) ?? [], depth + 1)
    }
  }
  walk(roots, 0)
  return rows
}
