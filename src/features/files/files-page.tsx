import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { filesApi, type FileMetadata } from '@/api/files'
import { type DemoFile } from '@/lib/demo-seed'
import { cn, formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { RefreshButton } from '@/components/business/refresh-button'
import {
  ScrollTable,
  StickyActionTd,
  StickyActionTh,
  TableTd,
  TableTh,
} from '@/components/business/scroll-table'
import { SurfaceCard } from '@/components/business/surface-card'

type Level = DemoFile['level']
type LevelFilter = 'all' | Level
type ExtFilter = 'all' | DemoFile['ext']

type Policy = {
  level: Level
  watermark: boolean
  lockCopy: boolean
  siem: boolean
}

/** L3 卡片上的部门胶囊，与设计稿一致，仅作本地展示。 */
const L3_DEPARTMENTS = ['技术研发部', '架构评审委员会']

const LEVELS: { id: LevelFilter; label: string }[] = [
  { id: 'all', label: '全部层级' },
  { id: 'L1', label: '公开阅读 (L1)' },
  { id: 'L2', label: '全员可见 (L2)' },
  { id: 'L3', label: '部门限定 (L3)' },
  { id: 'L4', label: '高密角色 (L4)' },
  { id: 'L5', label: '审批解密件 (L5)' },
]

function formatBytes(value?: number | null) {
  if (value == null || Number.isNaN(value)) return '—'
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`
  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function extOf(name: string, contentType?: string | null): DemoFile['ext'] {
  const lower = name.toLowerCase()
  if (lower.endsWith('.pdf') || contentType?.includes('pdf')) return 'pdf'
  if (lower.endsWith('.docx') || lower.endsWith('.doc') || contentType?.includes('word')) {
    return 'docx'
  }
  if (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.webp') ||
    contentType?.startsWith('image/')
  ) {
    return 'png'
  }
  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    contentType?.includes('sheet') ||
    contentType?.includes('excel')
  ) {
    return 'xlsx'
  }
  if (lower.endsWith('.zip') || contentType?.includes('zip')) return 'zip'
  return 'pdf'
}

function toDemoFile(item: FileMetadata, locale: string): DemoFile {
  return {
    id: String(item.id),
    name: item.originalFilename,
    ext: extOf(item.originalFilename, item.contentType),
    path: item.bizType ? `/${item.bizType}/` : '/document/',
    size: formatBytes(item.sizeBytes),
    updated: formatDateTime(item.createTime ?? undefined, locale) || '—',
    level: 'L2',
    hint: item.bizType || item.providerId,
    levelLabel: '全员内部开放 (L2)',
    owner: item.uploaderUserId ? `UID ${item.uploaderUserId}` : '—',
    creator: item.fileCode,
    hash: item.fileCode,
  }
}

const EXT_OPTIONS: { id: ExtFilter; label: string }[] = [
  { id: 'all', label: '' },
  { id: 'pdf', label: 'PDF' },
  { id: 'docx', label: 'Word' },
  { id: 'png', label: '图片' },
  { id: 'xlsx', label: 'Excel' },
  { id: 'zip', label: '压缩包' },
]

const LEVEL_BADGE: Record<
  Level,
  { label: string; icon: string; className: string }
> = {
  L1: {
    label: '完全公开共享 (L1)',
    icon: 'share',
    className:
      'border-border-light bg-surface-subtle-light text-foreground-muted-light',
  },
  L2: {
    label: '全员内部开放 (L2)',
    icon: 'public',
    className:
      'border-status-success/30 bg-status-success-bg-light text-status-success',
  },
  L3: {
    label: '部门限定 (L3)',
    icon: 'groups',
    className: 'border-secondary/20 bg-surface-container-low text-secondary',
  },
  L4: {
    label: '高密角色 (L4)',
    icon: 'lock',
    className:
      'border-status-warning/30 bg-status-warning-bg-light text-status-warning',
  },
  L5: {
    label: '绝密审批件 (L5)',
    icon: 'shield_person',
    className:
      'border-status-destructive/30 bg-status-destructive-bg-light text-status-destructive',
  },
}

const EXT_ICON: Record<DemoFile['ext'], { icon: string; className: string }> = {
  pdf: {
    icon: 'picture_as_pdf',
    className: 'bg-status-destructive-bg-light text-status-destructive',
  },
  docx: {
    icon: 'description',
    className: 'bg-status-info-bg-light text-status-info',
  },
  png: {
    icon: 'schema',
    className: 'bg-surface-container-low text-secondary',
  },
  xlsx: {
    icon: 'table_chart',
    className: 'bg-status-success-bg-light text-status-success',
  },
  zip: {
    icon: 'folder_zip',
    className: 'bg-surface-subtle-light text-foreground-muted-light',
  },
}

const ACCESS_LEVELS: {
  id: Level
  title: string
  chip?: string
  chipClass?: string
  body: string
}[] = [
  {
    id: 'L1',
    title: 'L1 - 完全公开 (Public)',
    chip: '互联网可读',
    chipClass: 'bg-surface-subtle-light text-foreground-muted-light',
    body: '允许生成对外免密分享链接，无水印保护，可公开匿名直链下载。',
  },
  {
    id: 'L2',
    title: 'L2 - 全员可见 (Internal)',
    chip: '企业认证',
    chipClass: 'bg-status-success-bg-light text-status-success',
    body: '所有通过 SSO 登录的在职员工均可直接在线查阅及按规范下载。',
  },
  {
    id: 'L3',
    title: 'L3 - 指定部门限定 (Departmental)',
    body: '仅限已选部门组织树成员直接访问。',
  },
  {
    id: 'L4',
    title: 'L4 - 敏感角色专属 (Role Restricted)',
    chip: 'RBAC管控',
    chipClass: 'bg-status-warning-bg-light text-status-warning',
    body: '仅匹配指定安全系统角色（如 ROLE_HR_LEAD、ROLE_EXEC）的成员才可解锁解密通道。',
  },
  {
    id: 'L5',
    title: 'L5 - 核心绝密/带工作流审批',
    body: '严禁批量导出。每次调阅必须发起在线审批，审批通过后由 KMS 分发临时动态令牌，调阅全程受安全水印审计。',
  },
]

const DEFENSES: {
  key: 'watermark' | 'lockCopy' | 'siem'
  title: string
  hint: string
}[] = [
  {
    key: 'watermark',
    title: '防截屏与全屏动态明暗水印',
    hint: '覆盖当前浏览人工号、姓名、客户端 IP 及毫秒级时间戳',
  },
  {
    key: 'lockCopy',
    title: '禁止本地另存为与划词复制',
    hint: '锁定 Web 浏览画布，拦截快捷键与剪切板写入',
  },
  {
    key: 'siem',
    title: '访问行为实时推流至 SIEM 审计中心',
    hint: '高频下载或异地 IP 尝试触发风控即刻熔断并封禁会话',
  },
]

/** 密级越高，默认打开的主动防御越多；L5 三条全开，对齐设计稿初态。 */
function defaultPolicy(level: Level): Policy {
  return {
    level,
    watermark: level === 'L4' || level === 'L5',
    lockCopy: level === 'L5',
    siem: level !== 'L1',
  }
}

function chipClass(id: LevelFilter, active: boolean) {
  if (id === 'L5') {
    return active
      ? 'bg-status-destructive text-white'
      : 'border border-status-destructive/20 bg-status-destructive-bg-light text-status-destructive'
  }
  if (active) return 'bg-primary text-on-primary shadow-xs'
  return 'bg-surface-subtle-light text-on-surface-variant hover:bg-surface-container-low'
}

function glyphOf(file: DemoFile) {
  const base = EXT_ICON[file.ext]
  return { icon: file.glyph ?? base.icon, className: base.className }
}

export function FilesPage() {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const uploadRef = useRef<HTMLInputElement>(null)
  const locale = i18n.language === 'en' ? 'en' : 'zh-CN'
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [level, setLevel] = useState<LevelFilter>('all')
  const [ext, setExt] = useState<ExtFilter>('all')
  const [directory, setDirectory] = useState('all')
  const [keyword, setKeyword] = useState('')
  const [draftKeyword, setDraftKeyword] = useState('')
  const [policies, setPolicies] = useState<Record<string, Policy>>({})
  const [selectedId, setSelectedId] = useState<string>()
  const [policyOpen, setPolicyOpen] = useState(true)
  const [checked, setChecked] = useState<string[]>([])
  const [draft, setDraft] = useState<Policy>(() => defaultPolicy('L2'))
  const [refreshSpin, setRefreshSpin] = useState(false)

  const listQuery = useQuery({
    queryKey: ['files', keyword, ext === 'all' ? undefined : ext],
    queryFn: () =>
      filesApi.page({
        current: 1,
        size: 100,
        keyword: keyword || undefined,
        contentType: ext === 'all' ? undefined : ext,
      }),
  })

  const files = useMemo(
    () => (listQuery.data?.records ?? []).map((item) => toDemoFile(item, locale)),
    [listQuery.data?.records, locale]
  )
  const directories = useMemo(
    () => Array.from(new Set(files.map((file) => file.path))),
    [files]
  )

  const uploadMutation = useMutation({
    mutationFn: (file: File) => filesApi.upload(file, 'document'),
    onSuccess: async () => {
      toast.success(t('files.uploaded'))
      await queryClient.invalidateQueries({ queryKey: ['files'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => filesApi.remove(id),
    onSuccess: async (_, id) => {
      toast.success(t('files.deleted'))
      setChecked((ids) => ids.filter((item) => item !== id))
      if (selectedId === id) setSelectedId(undefined)
      await queryClient.invalidateQueries({ queryKey: ['files'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const visible = useMemo(() => {
    return files.filter((file) => {
      const current = policies[file.id]?.level ?? file.level
      if (level !== 'all' && current !== level) return false
      if (directory !== 'all' && file.path !== directory) return false
      return true
    })
  }, [directory, files, level, policies])

  const selected = files.find((file) => file.id === selectedId) ?? visible[0]
  const allChecked =
    visible.length > 0 && visible.every((file) => checked.includes(file.id))

  async function refreshAll() {
    setRefreshSpin(true)
    await listQuery.refetch()
    window.setTimeout(() => setRefreshSpin(false), 400)
  }

  function levelOf(file: DemoFile) {
    return policies[file.id]?.level ?? file.level
  }

  function badgeOf(file: DemoFile) {
    const current = levelOf(file)
    const badge = LEVEL_BADGE[current]
    const label =
      current === file.level && file.levelLabel ? file.levelLabel : badge.label
    return { ...badge, label }
  }

  function savedPolicy(file: DemoFile) {
    return policies[file.id] ?? defaultPolicy(file.level)
  }

  function selectFile(file: DemoFile) {
    setSelectedId(file.id)
    setDraft(policies[file.id] ?? defaultPolicy(file.level))
    setPolicyOpen(true)
  }

  function closePolicy() {
    if (selected) setDraft(savedPolicy(selected))
    setPolicyOpen(false)
  }

  function toggleCheck(id: string) {
    setChecked((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]
    )
  }

  function toggleAll() {
    const visibleIds = visible.map((file) => file.id)
    setChecked((ids) => {
      if (allChecked) return ids.filter((id) => !visibleIds.includes(id))
      return Array.from(new Set([...ids, ...visibleIds]))
    })
  }

  const controlledCount = files.filter((file) => {
    const current = policies[file.id]?.level ?? file.level
    return current === 'L3' || current === 'L4' || current === 'L5'
  }).length

  return (
    <div className='flex flex-col gap-space-lg'>
      <PageHeader
        title={t('files.title')}
        description={t('files.subtitle')}
        actions={
          <>
            <RefreshButton
              spinning={refreshSpin || listQuery.isFetching}
              onClick={() => void refreshAll()}
            />
            <input
              ref={uploadRef}
              type='file'
              className='hidden'
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) uploadMutation.mutate(file)
              }}
            />
            <Button
              variant='brand'
              disabled={uploadMutation.isPending}
              onClick={() => uploadRef.current?.click()}
            >
              <MaterialIcon name='cloud_upload' size={18} />
              {t('files.upload')}
            </Button>
          </>
        }
      />

      <SurfaceCard className='border border-dashed border-border-light/80 bg-surface-container-low/40 px-space-md py-space-sm font-body-sm text-foreground-muted-light'>
        {t('files.gap')}
      </SurfaceCard>

      <div className='grid grid-cols-1 gap-space-md sm:grid-cols-2 lg:grid-cols-4'>
        <SurfaceCard className='flex flex-col justify-between border border-border-light/80 p-space-md'>
          <div className='flex items-start justify-between'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('files.usage')}
            </span>
            <IconTile name='pie_chart' />
          </div>
          <div className='mt-space-sm'>
            <div className='flex items-baseline gap-1.5'>
              <span className='font-headline-lg text-on-surface'>—</span>
            </div>
            <div className='mt-space-sm h-1.5 overflow-hidden rounded-full bg-surface-subtle-light'>
              <div className='h-1.5 w-0 rounded-full bg-secondary' />
            </div>
            <div className='mt-space-xs flex justify-between font-label-sm text-foreground-muted-light'>
              <span>{t('files.capacityLocal')}</span>
            </div>
          </div>
        </SurfaceCard>

        <SurfaceCard className='flex flex-col justify-between border border-border-light/80 p-space-md'>
          <div className='flex items-start justify-between'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('files.metricAssets')}
            </span>
            <IconTile name='folder_copy' />
          </div>
          <div className='mt-space-sm'>
            <div className='flex items-baseline gap-1.5'>
              <span className='font-headline-lg text-on-surface'>
                {Number(listQuery.data?.total ?? files.length).toLocaleString(
                  locale
                )}
              </span>
              <span className='font-body-sm text-foreground-muted-light'>
                {t('files.objects')}
              </span>
            </div>
            <p className='mt-space-sm flex items-center gap-1 font-label-sm text-foreground-muted-light'>
              <MaterialIcon name='inventory_2' size={16} />
              <span className='font-medium'>{t('files.assetsFromApi')}</span>
            </p>
          </div>
        </SurfaceCard>

        <SurfaceCard className='flex flex-col justify-between border border-border-light/80 p-space-md'>
          <div className='flex items-start justify-between'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('files.metricControlled')}
            </span>
            <IconTile name='encrypted' tone='warn' />
          </div>
          <div className='mt-space-sm'>
            <div className='flex items-baseline gap-1.5'>
              <span className='font-headline-lg text-on-surface'>
                {controlledCount.toLocaleString(locale)}
              </span>
              <span className='font-code-sm text-foreground-muted-light'>
                {t('files.controlledLocal')}
              </span>
            </div>
            <p className='mt-space-sm flex items-center gap-1 font-label-sm text-foreground-muted-light'>
              <span className='size-1.5 rounded-full bg-status-warning' />
              {t('files.controlledHint')}
            </p>
          </div>
        </SurfaceCard>

        <SurfaceCard className='flex flex-col justify-between border border-border-light/80 p-space-md'>
          <div className='flex items-start justify-between'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('files.metricAudits')}
            </span>
            <IconTile name='verified_user' tone='info' />
          </div>
          <div className='mt-space-sm'>
            <div className='flex items-baseline gap-1.5'>
              <span className='font-headline-lg text-on-surface'>—</span>
              <span className='font-body-sm text-foreground-muted-light'>
                {t('files.verifications')}
              </span>
            </div>
            <p className='mt-space-sm flex items-center gap-1 font-label-sm text-foreground-muted-light'>
              <MaterialIcon name='shield_lock' size={16} />
              <span className='font-medium'>{t('files.auditsUnavailable')}</span>
            </p>
          </div>
        </SurfaceCard>
      </div>

      <SurfaceCard className='flex flex-col gap-space-md border border-border-light/80 p-space-md'>
        <div className='flex flex-col items-stretch justify-between gap-space-md lg:flex-row lg:items-center'>
          <div className='flex flex-1 flex-wrap items-center gap-space-sm'>
            <div className='relative max-w-md min-w-[220px] flex-1'>
              <MaterialIcon
                name='search'
                size={18}
                className='absolute top-2.5 left-3 text-foreground-muted-light'
              />
              <input
                value={draftKeyword}
                onChange={(event) => setDraftKeyword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  setKeyword(draftKeyword.trim())
                }}
                placeholder={t('files.search')}
                className='h-9 w-full rounded-lg border border-border-light bg-surface-subtle-light pr-14 pl-9 font-body-sm text-on-surface outline-none placeholder:text-foreground-muted-light focus:border-secondary focus:ring-1 focus:ring-secondary'
              />
              <kbd className='absolute top-2 right-2.5 rounded border border-border-light bg-surface-container-lowest px-1.5 py-0.5 font-code-sm text-[10px] text-foreground-muted-light'>
                ⌘K
              </kbd>
            </div>
            <Select
              value={ext}
              onValueChange={(value) => setExt(value as ExtFilter)}
            >
              <SelectTrigger className='h-9 w-auto border-border-light bg-surface-container-lowest font-body-sm shadow-none'>
                <span className='text-foreground-muted-light'>
                  {t('files.type')}:
                </span>
                <SelectValue />
              </SelectTrigger>
              <SelectContent position='popper'>
                <SelectGroup>
                  {EXT_OPTIONS.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.id === 'all' ? t('files.allFormats') : option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Select value={directory} onValueChange={setDirectory}>
              <SelectTrigger className='h-9 w-auto max-w-[280px] border-border-light bg-surface-container-lowest font-body-sm shadow-none'>
                <MaterialIcon
                  name='account_tree'
                  size={16}
                  className='text-foreground-muted-light'
                />
                <SelectValue />
              </SelectTrigger>
              <SelectContent position='popper'>
                <SelectGroup>
                  <SelectItem value='all'>{t('files.root')}</SelectItem>
                  {directories.map((path) => (
                    <SelectItem key={path} value={path}>
                      {path}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className='flex items-center gap-space-sm self-end lg:self-auto'>
            <div className='flex items-center rounded-lg border border-border-light bg-surface-subtle-light p-0.5'>
              <button
                type='button'
                onClick={() => setView('list')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-label-sm',
                  view === 'list'
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                    : 'text-foreground-muted-light hover:text-on-surface'
                )}
              >
                <MaterialIcon name='view_list' size={16} />
                {t('files.list')}
              </button>
              <button
                type='button'
                onClick={() => setView('grid')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-label-sm',
                  view === 'grid'
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                    : 'text-foreground-muted-light hover:text-on-surface'
                )}
              >
                <MaterialIcon name='grid_view' size={16} />
                {t('files.grid')}
              </button>
            </div>
            <RefreshButton
              label={t('common.refresh')}
              onClick={() => {
                void refreshAll().then(() => toast.success(t('files.refreshed')))
              }}
            />
          </div>
        </div>
        <div className='flex items-center gap-space-xs overflow-x-auto border-t border-border-light/60 pt-space-xs'>
          <span className='pr-1 font-label-sm whitespace-nowrap text-foreground-muted-light'>
            {t('files.levelPolicy')}:
          </span>
          {LEVELS.map((item) => {
            const count =
              item.id === 'all'
                ? files.length
                : files.filter(
                    (file) => (policies[file.id]?.level ?? file.level) === item.id
                  ).length
            return (
              <button
                key={item.id}
                type='button'
                onClick={() => setLevel(item.id)}
                className={cn(
                  'rounded-full px-3 py-1 font-label-sm whitespace-nowrap',
                  chipClass(item.id, level === item.id)
                )}
              >
                {item.label}
                <span className='ml-1 font-code-sm opacity-80'>{count}</span>
              </button>
            )
          })}
        </div>
      </SurfaceCard>

      {/* 主从布局：列表选中资产后，右侧就地编辑策略，不弹出抽屉、不请求接口 */}
      <div className='flex flex-col items-start gap-space-lg xl:flex-row'>
        <SurfaceCard className='w-full min-w-0 flex-1 overflow-hidden border border-border-light/80'>
          {view === 'list' ? (
            <ScrollTable minWidth={860} className='rounded-none border-0'>
              <thead>
                <tr>
                  <TableTh className='w-10'>
                    <Checkbox
                      checked={allChecked}
                      onCheckedChange={() => toggleAll()}
                      aria-label={t('common.all')}
                    />
                  </TableTh>
                  <TableTh>{t('files.name')}</TableTh>
                  <TableTh className='hidden md:table-cell'>
                    {t('files.path')}
                  </TableTh>
                  <TableTh className='text-right'>{t('files.size')}</TableTh>
                  <TableTh>{t('files.levels')}</TableTh>
                  <TableTh className='hidden lg:table-cell'>
                    {t('files.modifier')}
                  </TableTh>
                  <StickyActionTh className='text-right'>
                    {t('common.actions')}
                  </StickyActionTh>
                </tr>
              </thead>
              <tbody className='font-body-sm'>
                {visible.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyPanel
                        icon='folder_off'
                        title={t('common.empty')}
                        description={t('files.emptyFiles')}
                      />
                    </td>
                  </tr>
                ) : (
                  visible.map((file) => {
                    const badge = badgeOf(file)
                    const glyph = glyphOf(file)
                    const active = file.id === selectedId && policyOpen
                    return (
                      <tr
                        key={file.id}
                        onClick={() => selectFile(file)}
                        className={cn(
                          'cursor-pointer transition-colors',
                          active
                            ? 'bg-secondary-fixed/30'
                            : 'hover:bg-surface-subtle-light/60'
                        )}
                      >
                        <TableTd>
                          <Checkbox
                            checked={checked.includes(file.id)}
                            onClick={(event) => event.stopPropagation()}
                            onCheckedChange={() => toggleCheck(file.id)}
                            aria-label={file.name}
                          />
                        </TableTd>
                        <TableTd className='max-w-[320px] whitespace-normal'>
                          <div className='flex min-w-0 items-center gap-space-sm'>
                            <span
                              className={cn(
                                'flex size-8 shrink-0 items-center justify-center rounded-lg',
                                glyph.className
                              )}
                            >
                              <MaterialIcon name={glyph.icon} size={20} />
                            </span>
                            <span className='min-w-0'>
                              <span className='block truncate font-body-md-medium text-on-surface'>
                                {file.name}
                              </span>
                              <span className='flex items-center gap-1 truncate font-label-sm text-foreground-muted-light'>
                                {file.alert ? (
                                  <span className='size-1.5 shrink-0 rounded-full bg-status-destructive' />
                                ) : null}
                                {file.hint}
                              </span>
                            </span>
                          </div>
                        </TableTd>
                        <TableTd className='hidden max-w-[160px] truncate font-code-sm text-foreground-muted-light md:table-cell'>
                          {file.path}
                        </TableTd>
                        <TableTd className='text-right font-code-sm'>
                          {file.size}
                        </TableTd>
                        <TableTd>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12px] font-medium',
                              badge.className
                            )}
                          >
                            <MaterialIcon name={badge.icon} size={14} />
                            {badge.label}
                          </span>
                        </TableTd>
                        <TableTd className='hidden text-foreground-muted-light lg:table-cell'>
                          <div className='truncate'>{file.owner}</div>
                          <div className='font-code-sm text-[11px]'>
                            {file.updated}
                          </div>
                        </TableTd>
                        <StickyActionTd className='text-right'>
                          <div className='inline-flex items-center justify-end gap-space-xs'>
                            <button
                              type='button'
                              onClick={(event) => {
                                event.stopPropagation()
                                selectFile(file)
                              }}
                              className={cn(
                                'rounded px-1.5 py-1 font-body-sm',
                                active
                                  ? 'bg-secondary-fixed/50 font-medium text-secondary'
                                  : 'text-on-surface-variant hover:bg-surface-subtle-light hover:text-secondary'
                              )}
                            >
                              {t('files.setPolicy')}
                            </button>
                            <button
                              type='button'
                              title={t('files.download')}
                              onClick={(event) => {
                                event.stopPropagation()
                                void filesApi
                                  .download(file.id, file.name)
                                  .catch((error: Error) =>
                                    toast.error(error.message)
                                  )
                              }}
                              className='rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                            >
                              <MaterialIcon name='download' size={18} />
                            </button>
                            <button
                              type='button'
                              title={t('common.delete')}
                              disabled={deleteMutation.isPending}
                              onClick={(event) => {
                                event.stopPropagation()
                                deleteMutation.mutate(file.id)
                              }}
                              className='rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                            >
                              <MaterialIcon name='delete' size={18} />
                            </button>
                            </div>
                        </StickyActionTd>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </ScrollTable>
          ) : (
            <div className='grid gap-space-sm p-space-md sm:grid-cols-2'>
              {visible.length === 0 ? (
                <EmptyPanel
                  className='col-span-full'
                  icon='folder_off'
                  title={t('common.empty')}
                  description={t('files.emptyFiles')}
                />
              ) : (
                visible.map((file) => {
                  const badge = badgeOf(file)
                  const glyph = glyphOf(file)
                  const active = file.id === selectedId && policyOpen
                  return (
                    <button
                      key={file.id}
                      type='button'
                      onClick={() => selectFile(file)}
                      className={cn(
                        'rounded-xl border p-3 text-left transition-colors',
                        active
                          ? 'border-secondary bg-secondary-fixed/30'
                          : 'border-border-light hover:bg-surface-subtle-light/60'
                      )}
                    >
                      <span className='flex items-start gap-2'>
                        <span
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center rounded-lg',
                            glyph.className
                          )}
                        >
                          <MaterialIcon name={glyph.icon} size={20} />
                        </span>
                        <span className='min-w-0'>
                          <span className='block truncate font-body-md-medium text-on-surface'>
                            {file.name}
                          </span>
                          <span className='block truncate font-code-sm text-foreground-muted-light'>
                            {file.path}
                          </span>
                        </span>
                      </span>
                      <span className='mt-3 flex items-center justify-between gap-2'>
                        <span className='font-code-sm text-on-surface'>
                          {file.size}
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                            badge.className
                          )}
                        >
                          {badge.label}
                        </span>
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          )}
          <div className='flex flex-col items-center justify-between gap-space-sm border-t border-border-light px-space-md py-3 font-body-sm text-foreground-muted-light sm:flex-row'>
            <div className='flex items-center gap-space-sm'>
              <span>
                {t('files.assetCount', { count: visible.length })}
              </span>
              <span className='font-medium text-secondary'>
                {t('files.selectedCount', { count: checked.length })}
              </span>
            </div>
            <div className='flex items-center gap-1'>
              <button
                type='button'
                disabled
                className='rounded border border-border-light px-2.5 py-1 text-foreground-muted-light/50'
              >
                {t('files.prev')}
              </button>
              <span className='rounded bg-secondary px-2.5 py-1 font-medium text-on-secondary'>
                1
              </span>
              <button
                type='button'
                disabled
                className='rounded border border-border-light px-2.5 py-1 text-foreground-muted-light/50'
              >
                {t('files.next')}
              </button>
            </div>
          </div>
        </SurfaceCard>

        {policyOpen && selected ? (
          <PolicyPanel
            file={selected}
            draft={draft}
            onDraft={setDraft}
            onClose={closePolicy}
            onRestore={() => setDraft(defaultPolicy(selected.level))}
            onSave={() => {
              setPolicies((current) => ({
                ...current,
                [selected.id]: draft,
              }))
              toast.success(t('files.policySavedLocal'))
            }}
          />
        ) : null}
      </div>
    </div>
  )
}

/**
 * 文件访问权限与安全策略。
 * L1–L5 与水印、禁存、SIEM 三条开关只改 draft；取消丢弃，保存写入页面内存。
 */
function PolicyPanel({
  file,
  draft,
  onDraft,
  onClose,
  onRestore,
  onSave,
}: {
  file: DemoFile
  draft: Policy
  onDraft: (value: Policy | ((current: Policy) => Policy)) => void
  onClose: () => void
  onRestore: () => void
  onSave: () => void
}) {
  const { t } = useTranslation()
  const glyph = glyphOf(file)

  return (
    <SurfaceCard className='flex w-full shrink-0 flex-col overflow-hidden border border-border-light/90 shadow-md xl:sticky xl:top-20 xl:max-h-[calc(100vh-6.5rem)] xl:w-[460px]'>
      <div className='flex items-start justify-between border-b border-border-light bg-surface-subtle-light/40 p-space-md'>
        <div>
          <div className='flex items-center gap-space-xs'>
            <span className='size-2 animate-pulse rounded-full bg-status-success' />
            <h2 className='font-headline-sm text-on-surface'>{t('files.policy')}</h2>
          </div>
          <p className='mt-0.5 font-label-sm text-foreground-muted-light'>
            {t('files.policyHint')}
          </p>
        </div>
        <button
          type='button'
          onClick={onClose}
          className='rounded-lg p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
          aria-label={t('common.cancel')}
        >
          <MaterialIcon name='close' size={20} />
        </button>
      </div>

      <div className='flex flex-col gap-space-md overflow-y-auto p-space-md'>
        <div className='flex flex-col gap-2 rounded-lg border border-border-light/60 bg-surface-subtle-light p-3'>
          <div className='flex items-start gap-2.5'>
            <span
              className={cn(
                'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded',
                glyph.className
              )}
            >
              <MaterialIcon name={glyph.icon} size={18} />
            </span>
            <div className='min-w-0 flex-1'>
              <div className='truncate font-body-md-medium text-on-surface'>
                {file.name}
              </div>
              <div className='mt-0.5 flex gap-3 font-code-sm text-[11px] text-foreground-muted-light'>
                <span>
                  {t('files.size')}: {file.size}
                </span>
                <span>
                  {t('files.creator')}: {file.creator}
                </span>
              </div>
            </div>
          </div>
          <div className='flex items-center justify-between border-t border-border-light/60 pt-2 font-label-sm text-foreground-muted-light'>
            <span>{t('files.hash')}:</span>
            <span className='rounded border border-border-light bg-surface-container-lowest px-1.5 py-0.5 font-code-sm text-[11px] text-on-surface'>
              {file.hash}
            </span>
          </div>
        </div>

        <div className='flex flex-col gap-space-xs'>
          <span className='font-label-sm tracking-wider text-foreground-muted-light uppercase'>
            {t('files.levelMatrix')}
          </span>
          <div className='flex flex-col gap-2'>
            {ACCESS_LEVELS.map((item) => {
              const active = draft.level === item.id
              return (
                <label
                  key={item.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-lg border p-3',
                    active
                      ? 'border-2 border-secondary bg-surface-container-low/60'
                      : 'border-border-light hover:bg-surface-subtle-light'
                  )}
                >
                  <input
                    type='radio'
                    name='file-access-level'
                    checked={active}
                    onChange={() =>
                      onDraft((current) => ({ ...current, level: item.id }))
                    }
                    className='mt-1 accent-secondary'
                  />
                  <span className='min-w-0 flex-1'>
                    <span className='flex w-full items-center justify-between gap-2'>
                      <span className='flex min-w-0 flex-wrap items-center gap-2'>
                        <span
                          className={cn(
                            'font-body-md-medium',
                            active ? 'font-semibold text-secondary' : 'text-on-surface'
                          )}
                        >
                          {item.title}
                        </span>
                        {item.chip ? (
                          <span
                            className={cn(
                              'rounded px-1.5 py-0.5 text-[11px]',
                              item.chipClass
                            )}
                          >
                            {item.chip}
                          </span>
                        ) : null}
                      </span>
                      {active && item.id === 'L5' ? (
                        <MaterialIcon
                          name='verified'
                          size={18}
                          className='shrink-0 text-secondary'
                        />
                      ) : null}
                    </span>
                    {item.id === 'L5' ? (
                      <span
                        className={cn(
                          'mt-1 block font-label-sm leading-relaxed',
                          active ? 'text-on-surface' : 'text-foreground-muted-light'
                        )}
                      >
                        严禁批量导出。每次调阅必须发起在线审批，审批通过后由 KMS
                        分发 <strong>2小时临时动态令牌</strong>
                        ，调阅全程受安全水印审计。
                      </span>
                    ) : (
                      <span className='mt-0.5 block font-label-sm text-foreground-muted-light'>
                        {item.body}
                      </span>
                    )}
                    {item.id === 'L3' ? (
                      <span className='mt-2 flex flex-wrap gap-1'>
                        {L3_DEPARTMENTS.map((name) => (
                          <span
                            key={name}
                            className='inline-flex items-center gap-1 rounded bg-surface-container-low px-2 py-0.5 text-[11px] font-medium text-secondary'
                          >
                            {name}
                            <MaterialIcon name='check' size={12} />
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </span>
                </label>
              )
            })}
          </div>
        </div>

        <div className='flex flex-col gap-space-sm border-t border-border-light/60 pt-space-sm'>
          <span className='font-label-sm tracking-wider text-foreground-muted-light uppercase'>
            {t('files.defenses')}
          </span>
          {DEFENSES.map((item) => (
            <div
              key={item.key}
              className='flex items-center justify-between rounded-lg border border-border-light bg-surface-container-lowest p-2.5'
            >
              <span className='pr-3'>
                <span className='block font-body-sm font-medium text-on-surface'>
                  {item.title}
                </span>
                <span className='block font-label-sm text-foreground-muted-light'>
                  {item.hint}
                </span>
              </span>
              <Switch
                tone='secondary'
                checked={draft[item.key]}
                onCheckedChange={(value) =>
                  onDraft((current) => ({ ...current, [item.key]: value }))
                }
              />
            </div>
          ))}
        </div>
      </div>

      <div className='flex items-center justify-between gap-space-sm border-t border-border-light bg-surface-container-lowest p-space-md'>
        <button
          type='button'
          onClick={onRestore}
          className='font-body-sm text-foreground-muted-light underline-offset-4 hover:text-on-surface hover:underline'
        >
          {t('files.restoreParent')}
        </button>
        <div className='flex items-center gap-space-sm'>
          <Button variant='outline' onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant='brand' onClick={onSave}>
            {t('files.savePolicy')}
          </Button>
        </div>
      </div>
    </SurfaceCard>
  )
}

function IconTile({
  name,
  tone = 'plain',
}: {
  name: string
  tone?: 'plain' | 'warn' | 'info'
}) {
  return (
    <span
      className={cn(
        'flex size-7 items-center justify-center rounded-lg',
        tone === 'plain' && 'bg-surface-container-low text-secondary',
        tone === 'warn' && 'bg-status-warning-bg-light text-status-warning',
        tone === 'info' && 'bg-status-info-bg-light text-status-info'
      )}
    >
      <MaterialIcon name={name} size={18} />
    </span>
  )
}
