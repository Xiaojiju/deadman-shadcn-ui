import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { rolesApi, type PermissionGroup } from '@/api/system'
import { withSeed } from '@/lib/seeded-list'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { DemoMark } from '@/components/business/demo-mark'
import { BlockSkeleton } from '@/components/business/block-skeleton'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { Forbidden } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import { SurfaceCard } from '@/components/business/surface-card'

type IconCategory = 'user' | 'security' | 'system' | 'storage'
type IconPill = 'all' | IconCategory

const ICON_CATALOG: { name: string; category: IconCategory }[] = [
  { name: 'manage_accounts', category: 'user' },
  { name: 'group', category: 'user' },
  { name: 'badge', category: 'user' },
  { name: 'shield', category: 'security' },
  { name: 'lock', category: 'security' },
  { name: 'key', category: 'security' },
  { name: 'verified_user', category: 'security' },
  { name: 'fingerprint', category: 'security' },
  { name: 'settings', category: 'system' },
  { name: 'tune', category: 'system' },
  { name: 'database', category: 'storage' },
  { name: 'hard_drive', category: 'storage' },
  { name: 'terminal', category: 'system' },
  { name: 'layers', category: 'system' },
  { name: 'folder', category: 'storage' },
  { name: 'notifications', category: 'system' },
  { name: 'mail', category: 'system' },
  { name: 'vital_signs', category: 'system' },
  { name: 'monitoring', category: 'system' },
  { name: 'widgets', category: 'system' },
]

const ICON_PILLS: IconPill[] = ['all', 'user', 'security', 'system', 'storage']

const ICON_SEARCH: Record<string, string> = {
  manage_accounts: 'user account org',
  group: 'user users org',
  badge: 'user org',
  verified_user: 'user security',
}

const FIELD_INPUT =
  'h-9 rounded-lg border border-input bg-transparent shadow-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20'

type GroupEditorState = {
  name: string
  code: string
  sort: string
  visible: boolean
  icon: string
  initialIcon: string
  codeLocked: boolean
}

const ICON_BY_CODE: Record<string, string> = {
  GRP_USER_ORG: 'manage_accounts',
  GRP_SECURITY_AUDIT: 'shield',
  GRP_SYS_PARAM: 'settings',
  GRP_DATA_DICT: 'dataset',
  GRP_MSG_NOTICE: 'notifications',
  UNASSIGNED_BUFFER: 'inventory_2',
}

function demoGroups(en: boolean): PermissionGroup[] {
  const label = (zh: string, english: string) => (en ? english : zh)
  return [
    {
      code: 'GRP_USER_ORG',
      label: label('组织人事管理', 'People and organization'),
      permissions: [
        { code: 'user:list', label: label('查看用户', 'List users') },
        { code: 'user:create', label: label('新建用户', 'Create user') },
        { code: 'dept:tree', label: label('部门树', 'Department tree') },
        { code: 'position:list', label: label('职位目录', 'Positions') },
      ],
    },
    {
      code: 'GRP_SECURITY_AUDIT',
      label: label('安全合规与审计', 'Security and audit'),
      permissions: [
        { code: 'audit:read', label: label('审计查询', 'Read audit') },
        { code: 'role:grant', label: label('角色授权', 'Grant roles') },
        { code: 'session:revoke', label: label('吊销会话', 'Revoke session') },
      ],
    },
    {
      code: 'GRP_SYS_PARAM',
      label: label('系统核心底座与参数', 'Platform parameters'),
      permissions: [
        { code: 'config:read', label: label('读取配置', 'Read config') },
        { code: 'config:write', label: label('修改配置', 'Write config') },
        { code: 'file:policy', label: label('文件策略', 'File policy') },
      ],
    },
    {
      code: 'GRP_DATA_DICT',
      label: label('数据字典与元数据', 'Dictionaries'),
      permissions: [
        { code: 'dict:read', label: label('查看字典', 'Read dictionary') },
        { code: 'dict:write', label: label('维护字典项', 'Edit items') },
      ],
    },
    {
      code: 'GRP_MSG_NOTICE',
      label: label('消息调度与模板网关', 'Notification gateway'),
      permissions: [
        { code: 'notice:send', label: label('发送通知', 'Send notice') },
        { code: 'notice:template', label: label('模板只读', 'Templates') },
      ],
    },
    {
      code: 'UNASSIGNED_BUFFER',
      label: label('未归类权限挂载池', 'Unassigned buffer'),
      permissions: [
        { code: 'scan:new', label: label('新扫描切面', 'Newly scanned') },
        { code: 'api:orphan', label: label('未绑定接口', 'Unbound API') },
      ],
    },
  ]
}

function GroupEditorDialog({
  editor,
  onChange,
  onClose,
}: {
  editor: GroupEditorState
  onChange: (next: GroupEditorState) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: () =>
      rolesApi.saveGroup({
        code: editor.code.trim(),
        label: editor.name.trim(),
        icon: editor.icon,
        sortOrder: Number(editor.sort) || 0,
        visible: editor.visible,
      }),
    onSuccess: () => {
      toast.success(t('common.success'))
      void queryClient.invalidateQueries({ queryKey: ['permission-catalog'] })
      onClose()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })
  const [query, setQuery] = useState('')
  const [pill, setPill] = useState<IconPill>('all')
  const selected = ICON_CATALOG.find((item) => item.name === editor.icon)
  const icons = ICON_CATALOG.filter((item) => {
    if (pill !== 'all' && item.category !== pill) return false
    const keyword = query.trim().toLowerCase()
    return (
      keyword.length === 0 ||
      item.name.includes(keyword) ||
      (ICON_SEARCH[item.name] ?? '').includes(keyword)
    )
  })

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('permissions.editorTitle')}
      description={t('permissions.editorSubtitle')}
      className='max-w-200 rounded-2xl border-0 bg-surface-container-lowest shadow-xl'
      headerClassName='items-center border-b-0 bg-surface-subtle-light/60 px-6 py-4'
      bodyClassName='px-6 py-6'
      footerClassName='gap-3 border-t-0 bg-surface-subtle-light/60 px-6 py-4'
      leading={
        <span className='flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground'>
          <MaterialIcon name='category' size={18} />
        </span>
      }
      footer={
        <>
          <Button
            variant='outline'
            className='bg-surface-container-lowest px-4 shadow-sm'
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
          <Button
            className='px-5'
            isLoading={save.isPending}
            disabled={!editor.name.trim() || !editor.code.trim()}
            onClick={() => save.mutate()}
          >
            {t('permissions.saveGroup')}
          </Button>
        </>
      }
    >
      <div className='flex flex-col gap-6'>
        <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
          <div className='flex flex-col gap-2'>
            <Label className='flex items-center gap-1 font-label-sm text-xs text-foreground-light'>
              <span>{t('permissions.groupName')}</span>
              <span className='text-destructive'>*</span>
            </Label>
            <Input
              value={editor.name}
              className={cn(FIELD_INPUT, 'font-body-sm text-[13px]')}
              onChange={(event) =>
                onChange({ ...editor, name: event.target.value })
              }
            />
            <span className='font-label-sm text-[11px] font-normal text-foreground-muted-light'>
              {t('permissions.groupNameHint')}
            </span>
          </div>
          <div className='flex flex-col gap-2'>
            <Label className='flex items-center gap-1 font-label-sm text-xs text-foreground-light'>
              <span>{t('permissions.groupCode')}</span>
              <span className='text-destructive'>*</span>
            </Label>
            <Input
              value={editor.code}
              disabled={editor.codeLocked}
              className={cn(FIELD_INPUT, 'font-code-sm text-xs')}
              onChange={(event) =>
                onChange({ ...editor, code: event.target.value })
              }
            />
            <span className='font-label-sm text-[11px] font-normal text-foreground-muted-light'>
              {t('permissions.groupCodeHint')}
            </span>
          </div>
          <div className='flex flex-col gap-2'>
            <Label className='font-label-sm text-xs text-foreground-light'>
              {t('permissions.sort')}
            </Label>
            <Input
              type='number'
              value={editor.sort}
              className={cn(FIELD_INPUT, 'font-body-sm text-[13px]')}
              onChange={(event) =>
                onChange({ ...editor, sort: event.target.value })
              }
            />
          </div>
          <div className='flex flex-col gap-2'>
            <Label className='font-label-sm text-xs text-foreground-light'>
              {t('permissions.status')}
            </Label>
            <RadioGroup
              value={editor.visible ? 'visible' : 'hidden'}
              className='flex h-9 flex-row items-center gap-6'
              onValueChange={(value) =>
                onChange({ ...editor, visible: value === 'visible' })
              }
            >
              <div className='flex items-center gap-2'>
                <RadioGroupItem value='visible' id='perm-group-visible' />
                <Label
                  htmlFor='perm-group-visible'
                  className='font-body-sm font-normal text-on-surface'
                >
                  {t('permissions.statusVisible')}
                </Label>
              </div>
              <div className='flex items-center gap-2'>
                <RadioGroupItem value='hidden' id='perm-group-hidden' />
                <Label
                  htmlFor='perm-group-hidden'
                  className='font-body-sm font-normal text-foreground-muted-light'
                >
                  {t('permissions.statusHidden')}
                </Label>
              </div>
            </RadioGroup>
          </div>
        </div>

        <div className='flex flex-col gap-2 pt-1'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <Label className='flex items-center gap-1.5 font-label-sm text-xs text-foreground-light'>
              <MaterialIcon
                name='palette'
                size={16}
                className='text-secondary'
              />
              <span>{t('permissions.icon')}</span>
            </Label>
            <span className='font-label-sm text-[11px] font-normal text-foreground-muted-light'>
              {t('permissions.iconSupport')}
            </span>
          </div>
          <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-subtle-light p-2'>
            <div className='flex min-w-0 items-center gap-4'>
              <span className='flex size-14 shrink-0 items-center justify-center rounded-xl bg-secondary text-on-primary shadow-sm'>
                <MaterialIcon name={editor.icon} size={32} />
              </span>
              <div className='flex min-w-0 flex-col'>
                <span className='truncate font-body-md-medium text-foreground-light'>
                  {editor.icon}
                </span>
                {selected ? (
                  <span className='font-code-sm text-[11px] text-foreground-muted-light'>
                    {t('permissions.iconCategory', {
                      category: t(
                        `permissions.iconCategories.${selected.category}`
                      ),
                    })}
                  </span>
                ) : null}
              </div>
            </div>
            <Button
              variant='outline'
              size='sm'
              className='bg-surface-container-lowest px-3 text-foreground-muted-light shadow-sm hover:text-foreground-light'
              onClick={() => onChange({ ...editor, icon: editor.initialIcon })}
            >
              {t('permissions.restoreDefault')}
            </Button>
          </div>
          <div className='flex flex-col gap-2 rounded-xl bg-surface-subtle-light/40 p-4'>
            <div className='flex flex-col gap-2 sm:flex-row sm:items-center'>
              <div className='relative min-w-0 flex-1'>
                <MaterialIcon
                  name='search'
                  size={16}
                  className='absolute top-2 left-2.5 text-outline'
                />
                <Input
                  value={query}
                  placeholder={t('permissions.iconSearch')}
                  className='h-8 rounded-lg border-input bg-transparent pl-8 font-body-sm text-[13px] shadow-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20'
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <div className='flex items-center gap-1 overflow-x-auto py-0.5'>
                {ICON_PILLS.map((item) => (
                  <button
                    key={item}
                    type='button'
                    onClick={() => setPill(item)}
                    className={cn(
                      'shrink-0 rounded-md px-2.5 py-1 font-label-sm',
                      pill === item
                        ? 'bg-primary font-medium text-primary-foreground'
                        : 'bg-surface-container-lowest text-foreground-muted-light hover:text-on-surface'
                    )}
                  >
                    {t(`permissions.iconPills.${item}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className='grid max-h-44 grid-cols-6 gap-2 overflow-y-auto p-1.5 sm:grid-cols-8 md:grid-cols-10'>
              {icons.length === 0 ? (
                <p className='col-span-full py-6 text-center font-body-sm text-foreground-muted-light'>
                  {t('permissions.iconEmpty')}
                </p>
              ) : (
                icons.map((item) => {
                  const active = editor.icon === item.name
                  return (
                    <button
                      key={item.name}
                      type='button'
                      title={item.name}
                      aria-pressed={active}
                      onClick={() => onChange({ ...editor, icon: item.name })}
                      className={cn(
                        'relative flex items-center justify-center rounded-lg p-2 transition-colors',
                        active
                          ? 'bg-secondary text-on-primary shadow-xs'
                          : 'bg-surface-container-lowest text-on-surface hover:bg-secondary-fixed/50 hover:text-secondary'
                      )}
                    >
                      <MaterialIcon name={item.name} size={22} />
                      {active ? (
                        <span className='absolute right-0.5 bottom-0.5 flex size-3.5 items-center justify-center rounded-full bg-surface-container-lowest text-secondary'>
                          <Check className='size-2.5' strokeWidth={3} />
                        </span>
                      ) : null}
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  )
}

export function PermissionsPage() {
  const { t, i18n } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const en = i18n.language.startsWith('en')
  const allowed = canOpen('/system/permissions')
  const catalog = useQuery({
    queryKey: ['permission-catalog'],
    queryFn: rolesApi.permissions,
    retry: false,
    enabled: allowed,
  })
  const seed = useMemo(() => demoGroups(en), [en])
  const seeded = withSeed(catalog.data, seed, {
    error: catalog.error,
    pending: catalog.isPending,
  })
  const [keyword, setKeyword] = useState('')
  const [selectedCode, setSelectedCode] = useState<string>()
  const [editor, setEditor] = useState<GroupEditorState | null>(null)
  const openGroupEditor = (seed?: {
    name: string
    code: string
    visible: boolean
    icon: string
    sort?: string
  }) => {
    const icon = seed?.icon ?? 'manage_accounts'
    setEditor({
      name: seed?.name ?? '',
      code: seed?.code ?? '',
      sort: seed?.sort ?? '0',
      visible: seed?.visible ?? true,
      icon,
      initialIcon: icon,
      codeLocked: Boolean(seed?.code),
    })
  }
  const filtered = seeded.items.filter((group) => {
    const q = keyword.trim().toLowerCase()
    if (!q) return true
    return `${group.label} ${group.code}`.toLowerCase().includes(q)
  })
  const current =
    filtered.find((group) => group.code === selectedCode) ?? filtered[0]
  const total = seeded.items.reduce(
    (sum, group) => sum + (group.permissions?.length ?? 0),
    0
  )
  const unassigned =
    seeded.items.find((group) => group.code === 'UNASSIGNED_BUFFER')
      ?.permissions.length ?? 0
  const mapped = Math.max(total - unassigned, 0)
  const ratio = total === 0 ? 0 : Math.round((mapped / total) * 1000) / 10

  if (!authPending && !allowed) return <Forbidden />
  return (
    <div className='space-y-space-md'>
      <PageHeader
        title={t('permissions.title')}
        badge={<Badge>{t('permissions.badge')}</Badge>}
        description={t('permissions.subtitle')}
        actions={
          <>
            <RefreshButton
              spinning={catalog.isFetching}
              label={t('common.refresh')}
              onClick={() => void catalog.refetch()}
            />
            <Button onClick={() => openGroupEditor()}>
              <MaterialIcon name='add_circle' size={18} />
              {t('permissions.createGroup')}
            </Button>
          </>
        }
      />
      <SurfaceCard className='relative overflow-hidden p-4'>
        <div className='absolute inset-y-0 left-0 w-1 bg-secondary' />
        <div className='flex flex-wrap items-start justify-between gap-3 pl-2'>
          <div className='flex gap-3'>
            <span className='flex h-10 w-10 items-center justify-center rounded-lg bg-secondary-fixed text-on-secondary-fixed'>
              <MaterialIcon name='policy' size={20} />
            </span>
            <div>
              <div className='flex flex-wrap items-center gap-2'>
                <h2 className='font-headline-sm'>{t('permissions.health')}</h2>
                {seeded.seeded ? <DemoMark /> : null}
              </div>
              <p className='mt-1 max-w-3xl font-body-sm text-muted-foreground'>
                {t('permissions.gap')}
              </p>
            </div>
          </div>
          <Badge tone='success'>
            {mapped}/{total || '—'}
          </Badge>
        </div>
      </SurfaceCard>
      <div className='grid items-start gap-4 lg:grid-cols-12'>
        <div className='flex flex-col gap-3 lg:col-span-4'>
          <SurfaceCard className='p-4'>
            <div className='mb-3 flex items-center justify-between gap-2'>
              <div className='flex items-center gap-2'>
                <h2 className='font-headline-sm'>
                  {t('permissions.groupList')}
                </h2>
                <Badge>{seeded.items.length}</Badge>
              </div>
            </div>
            <div className='relative'>
              <MaterialIcon
                name='search'
                size={16}
                className='absolute top-2.5 left-3 text-muted-foreground'
              />
              <Input
                value={keyword}
                placeholder={t('permissions.filter')}
                className='bg-transparent pl-9'
                onChange={(event) => setKeyword(event.target.value)}
              />
            </div>
          </SurfaceCard>
          <div className='flex flex-col gap-3'>
            {catalog.isPending && !seeded.seeded ? (
              <SurfaceCard>
                <BlockSkeleton rows={5} />
              </SurfaceCard>
            ) : filtered.length === 0 ? (
              <SurfaceCard>
                <EmptyPanel
                  dense
                  icon='policy'
                  title={t('common.noResult')}
                  description={t('permissions.filter')}
                />
              </SurfaceCard>
            ) : (
              filtered.map((group) => {
                const active = current?.code === group.code
                const ungrouped = group.code === 'UNASSIGNED_BUFFER'
                const count = group.permissions?.length ?? 0
                return (
                  <button
                    key={group.code}
                    type='button'
                    onClick={() => setSelectedCode(group.code)}
                    className={cn(
                      'w-full rounded-xl bg-surface-container-lowest p-4 text-left shadow-xs transition-all',
                      active
                        ? 'border-2 border-secondary shadow-sm ring-4 ring-secondary/10'
                        : 'border border-border-light/80 hover:border-outline-variant hover:shadow-sm'
                    )}
                  >
                    <span className='mb-2 flex items-center justify-between gap-2'>
                      <span className='min-w-0 truncate font-code-sm text-xs font-semibold text-foreground-muted-light'>
                        {group.code}
                      </span>
                      <Badge tone={ungrouped ? 'warning' : 'default'}>
                        {count}
                      </Badge>
                    </span>
                    <h2 className='mb-2 font-body-md-medium leading-snug text-on-surface'>
                      {group.label}
                    </h2>
                    <span className='flex items-center justify-between gap-2 border-t border-border-light/60 pt-2 font-body-sm text-on-surface-variant'>
                      <span className='truncate'>
                        {ungrouped
                          ? t('permissions.unassigned')
                          : t('permissions.permCount', { count })}
                      </span>
                    </span>
                  </button>
                )
              })
            )}
          </div>
          <SurfaceCard className='p-4'>
            <h2 className='mb-3 font-headline-sm'>{t('permissions.health')}</h2>
            <div className='mb-2 flex items-center justify-between font-body-sm text-muted-foreground'>
              <span>{t('permissions.healthMapped')}</span>
              <span className='font-code-sm text-on-surface'>
                {mapped} / {total} ({ratio}%)
              </span>
            </div>
            <div className='h-2 overflow-hidden rounded-full bg-surface-container-low'>
              <div
                className='h-full rounded-full bg-secondary'
                style={{ width: `${ratio}%` }}
              />
            </div>
            <p className='mt-2 font-body-sm text-muted-foreground'>
              {t('permissions.healthHint')}
            </p>
          </SurfaceCard>
        </div>
        <SurfaceCard className='p-5 lg:col-span-8'>
          {catalog.isPending && !seeded.seeded ? (
            <BlockSkeleton rows={8} className='p-0' />
          ) : current ? (
            <>
              <div className='flex flex-wrap items-start justify-between gap-3'>
                <div className='flex items-start gap-3'>
                  <span className='flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-on-primary'>
                    <MaterialIcon
                      name={
                        current.icon || ICON_BY_CODE[current.code] || 'policy'
                      }
                      size={26}
                    />
                  </span>
                  <div>
                    <div className='flex flex-wrap items-center gap-2'>
                      <h2 className='font-headline-sm'>{current.label}</h2>
                      <Badge>{current.code}</Badge>
                      {current.code === 'UNASSIGNED_BUFFER' ? (
                        <Badge tone='warning'>
                          {t('permissions.unassigned')}
                        </Badge>
                      ) : null}
                      {current.visible === false ? (
                        <Badge>{t('permissions.statusHidden')}</Badge>
                      ) : null}
                      <Badge>
                        {t('permissions.permCount', {
                          count: current.permissions?.length ?? 0,
                        })}
                      </Badge>
                    </div>
                    <p className='mt-1 font-body-sm text-muted-foreground'>
                      {t('permissions.subtitle')}
                    </p>
                  </div>
                </div>
                <Button
                  variant='outline'
                  onClick={() =>
                    openGroupEditor({
                      name: current.label,
                      code: current.code,
                      visible: current.visible !== false,
                      icon:
                        current.icon || ICON_BY_CODE[current.code] || 'policy',
                      sort: String(current.sortOrder ?? 0),
                    })
                  }
                >
                  <MaterialIcon name='edit' size={16} />
                  {t('permissions.editGroup')}
                </Button>
              </div>
              <div className='mt-4 overflow-hidden rounded-xl border border-border'>
                {(current.permissions ?? []).length === 0 ? (
                  <EmptyPanel
                    dense
                    icon='policy'
                    title={t('permissions.empty')}
                    description={t('permissions.gap')}
                  />
                ) : (
                  (current.permissions ?? []).map((item) => (
                    <div
                      key={item.code}
                      className='flex items-center justify-between gap-3 border-b border-border px-3 py-2.5 last:border-0'
                    >
                      <div className='min-w-0'>
                        <div className='font-body-md-medium'>{item.label}</div>
                      </div>
                      <Badge className='font-code-sm'>{item.code}</Badge>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <EmptyPanel
              icon='policy'
              title={t('common.noResult')}
              description={t('permissions.empty')}
            />
          )}
        </SurfaceCard>
      </div>
      {editor ? (
        <GroupEditorDialog
          editor={editor}
          onChange={setEditor}
          onClose={() => setEditor(null)}
        />
      ) : null}
    </div>
  )
}
