import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DEMO_FILES, type DemoFile } from '@/lib/demo-seed'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Sheet } from '@/components/ui/sheet'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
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

const LEVELS: { id: LevelFilter; label: string; count: string }[] = [
  { id: 'all', label: '全部层级', count: '3,842' },
  { id: 'L1', label: '公开阅读 (L1)', count: '1,420' },
  { id: 'L2', label: '全员可见 (L2)', count: '1,206' },
  { id: 'L3', label: '部门限定 (L3)', count: '820' },
  { id: 'L4', label: '高密角色 (L4)', count: '312' },
  { id: 'L5', label: '审批解密件 (L5)', count: '84' },
]

const EXT_OPTIONS: { id: ExtFilter; label: string }[] = [
  { id: 'all', label: '' },
  { id: 'pdf', label: 'PDF' },
  { id: 'docx', label: 'Word' },
  { id: 'png', label: '图片' },
  { id: 'xlsx', label: 'Excel' },
  { id: 'md', label: 'Markdown' },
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
    icon: 'image',
    className: 'bg-surface-container-low text-secondary',
  },
  xlsx: {
    icon: 'table_chart',
    className: 'bg-status-success-bg-light text-status-success',
  },
  md: {
    icon: 'article',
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
    body: '严禁批量导出。每次调阅必须发起在线审批，审批通过后由 KMS 分发 2 小时临时动态令牌，调阅全程受安全水印审计。',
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

export function FilesPage() {
  const { t } = useTranslation()
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [level, setLevel] = useState<LevelFilter>('all')
  const [ext, setExt] = useState<ExtFilter>('all')
  const [keyword, setKeyword] = useState('')
  const [policies, setPolicies] = useState<Record<string, Policy>>({})
  const [selectedId, setSelectedId] = useState('')
  const [policyOpen, setPolicyOpen] = useState(false)
  const [checked, setChecked] = useState<string[]>([])
  const [draft, setDraft] = useState<Policy>(() => defaultPolicy('L1'))

  const visible = useMemo(() => {
    const query = keyword.trim().toLowerCase()
    return DEMO_FILES.filter((file) => {
      const current = policies[file.id]?.level ?? file.level
      if (level !== 'all' && current !== level) return false
      if (ext !== 'all' && file.ext !== ext) return false
      if (!query) return true
      const hay =
        `${file.name} ${file.ext} ${file.owner} ${file.path}`.toLowerCase()
      return hay.includes(query)
    })
  }, [ext, keyword, level, policies])

  const selected = DEMO_FILES.find((file) => file.id === selectedId)
  const allChecked =
    visible.length > 0 && visible.every((file) => checked.includes(file.id))

  function levelOf(file: DemoFile) {
    return policies[file.id]?.level ?? file.level
  }

  function selectFile(file: DemoFile, openPolicy = true) {
    setSelectedId(file.id)
    setDraft(policies[file.id] ?? defaultPolicy(file.level))
    if (openPolicy) setPolicyOpen(true)
  }

  function closePolicy() {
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

  function unsupported() {
    toast(t('common.unsupported'))
  }

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('files.title')}
        status={<DemoMark />}
        description={t('files.subtitle')}
        actions={
          <>
            <Button variant='outline' onClick={unsupported}>
              <MaterialIcon name='create_new_folder' size={18} />
              {t('files.newFolder')}
            </Button>
            <Button variant='brand' onClick={unsupported}>
              <MaterialIcon name='cloud_upload' size={18} />
              {t('files.upload')}
            </Button>
          </>
        }
      />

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
              <span className='font-headline-lg text-on-surface'>642.8 GB</span>
              <span className='font-body-sm text-foreground-muted-light'>
                / 2 TB
              </span>
            </div>
            <div className='mt-space-sm h-1.5 overflow-hidden rounded-full bg-surface-subtle-light'>
              <div className='h-1.5 w-[31.4%] rounded-full bg-secondary' />
            </div>
            <div className='mt-space-xs flex justify-between font-label-sm text-foreground-muted-light'>
              <span>{t('files.allocated')}</span>
              <span className='font-code-sm font-medium text-on-surface'>
                31.4%
              </span>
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
              <span className='font-headline-lg text-on-surface'>3,842</span>
              <span className='font-body-sm text-foreground-muted-light'>
                {t('files.objects')}
              </span>
            </div>
            <p className='mt-space-sm flex items-center gap-1 font-label-sm text-status-success'>
              <MaterialIcon name='trending_up' size={16} />
              <span className='font-medium'>{t('files.weekAdded')}</span>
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
              <span className='font-headline-lg text-on-surface'>1,216</span>
              <span className='font-code-sm text-foreground-muted-light'>
                (31.6%)
              </span>
            </div>
            <p className='mt-space-sm flex items-center gap-1 font-label-sm text-foreground-muted-light'>
              <span className='h-1.5 w-1.5 rounded-full bg-status-warning' />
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
              <span className='font-headline-lg text-on-surface'>14,290</span>
              <span className='font-body-sm text-foreground-muted-light'>
                {t('files.verifications')}
              </span>
            </div>
            <p className='mt-space-sm flex items-center gap-1 font-label-sm text-status-destructive'>
              <MaterialIcon name='shield_lock' size={16} />
              <span className='font-medium'>{t('files.blocked')}</span>
            </p>
          </div>
        </SurfaceCard>
      </div>

      <SurfaceCard className='space-y-space-md border border-border-light/80 p-space-md'>
        <div className='flex flex-col items-stretch justify-between gap-space-md lg:flex-row lg:items-center'>
          <div className='flex flex-1 flex-wrap items-center gap-space-sm'>
            <div className='relative max-w-md min-w-[220px] flex-1'>
              <MaterialIcon
                name='search'
                size={18}
                className='absolute top-2.5 left-3 text-foreground-muted-light'
              />
              <input
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder={t('files.search')}
                className='h-9 w-full rounded-lg border border-border-light bg-surface-subtle-light pr-14 pl-9 font-body-sm text-on-surface outline-none placeholder:text-foreground-muted-light focus:border-secondary focus:ring-1 focus:ring-secondary'
              />
              <kbd className='absolute top-2 right-2.5 rounded border border-border-light bg-surface-container-lowest px-1.5 py-0.5 font-code-sm text-[10px] text-foreground-muted-light'>
                ⌘K
              </kbd>
            </div>
            <label className='inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-light bg-surface-container-lowest px-3 font-body-sm'>
              <span className='text-foreground-muted-light'>
                {t('files.type')}:
              </span>
              <Select
                value={ext}
                onValueChange={(value) => setExt(value as ExtFilter)}
              >
                <SelectTrigger className='h-8 w-[120px] border-0 bg-transparent shadow-none'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXT_OPTIONS.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.id === 'all'
                        ? t('files.allFormats')
                        : option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <button
              type='button'
              onClick={unsupported}
              className='inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-light bg-surface-container-lowest px-3 font-body-sm text-on-surface hover:bg-surface-subtle-light'
            >
              <MaterialIcon
                name='account_tree'
                size={16}
                className='text-foreground-muted-light'
              />
              {t('files.root')}
              <MaterialIcon
                name='arrow_drop_down'
                size={16}
                className='text-foreground-muted-light'
              />
            </button>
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
            <button
              type='button'
              title={t('common.refresh')}
              onClick={() => toast('已刷新本地演示列表')}
              className='flex h-9 w-9 items-center justify-center rounded-lg border border-border-light text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
            >
              <MaterialIcon name='refresh' size={18} />
            </button>
          </div>
        </div>
        <div className='flex items-center gap-space-xs overflow-x-auto border-t border-border-light/60 pt-space-xs'>
          <span className='pr-1 font-label-sm whitespace-nowrap text-foreground-muted-light'>
            {t('files.levelPolicy')}:
          </span>
          {LEVELS.map((item) => (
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
              <span className='ml-1 font-code-sm opacity-80'>{item.count}</span>
            </button>
          ))}
        </div>
      </SurfaceCard>

      <SurfaceCard className='w-full overflow-hidden border border-border-light/80'>
          {view === 'list' ? (
            <ScrollTable minWidth={1100} className='rounded-none border-0'>
                <thead>
                  <tr>
                    <TableTh className='w-10'>
                      <input
                        type='checkbox'
                        checked={allChecked}
                        onChange={toggleAll}
                        aria-label={t('common.all')}
                        className='accent-secondary'
                      />
                    </TableTh>
                    <TableTh>{t('files.name')}</TableTh>
                    <TableTh>{t('files.path')}</TableTh>
                    <TableTh className='text-right'>{t('files.size')}</TableTh>
                    <TableTh>{t('files.levels')}</TableTh>
                    <TableTh>{t('files.modifier')}</TableTh>
                    <StickyActionTh>{t('common.actions')}</StickyActionTh>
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
                      const badge = LEVEL_BADGE[levelOf(file)]
                      const glyph = EXT_ICON[file.ext]
                      const active = file.id === selectedId && policyOpen
                      return (
                        <tr
                          key={file.id}
                          onClick={() => selectFile(file)}
                          className={cn(
                            'cursor-pointer transition-colors',
                            active
                              ? 'bg-surface-container-high/60'
                              : 'hover:bg-surface-subtle-light'
                          )}
                        >
                          <TableTd>
                            <input
                              type='checkbox'
                              checked={checked.includes(file.id)}
                              onClick={(event) => event.stopPropagation()}
                              onChange={() => toggleCheck(file.id)}
                              aria-label={file.name}
                              className='accent-secondary'
                            />
                          </TableTd>
                          <TableTd className='max-w-[320px] whitespace-normal'>
                            <div className='flex min-w-0 items-center gap-space-sm'>
                              <span
                                className={cn(
                                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                                  glyph.className
                                )}
                              >
                                <MaterialIcon name={glyph.icon} size={20} />
                              </span>
                              <span className='min-w-0'>
                                <span className='block truncate font-body-md-medium text-on-surface'>
                                  {file.name}
                                </span>
                                <span className='block truncate font-label-sm text-foreground-muted-light'>
                                  {file.tags.join(' · ')}
                                </span>
                              </span>
                            </div>
                          </TableTd>
                          <TableTd className='font-code-sm text-foreground-muted-light'>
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
                          <TableTd className='text-foreground-muted-light'>
                            <div>{file.owner}</div>
                            <div className='font-code-sm text-[11px]'>
                              {file.updated}
                            </div>
                          </TableTd>
                          <StickyActionTd>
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
                                    ? 'bg-surface-container-high font-medium text-secondary'
                                    : 'text-on-surface-variant hover:bg-surface-subtle-light hover:text-secondary'
                                )}
                              >
                                {t('files.setPolicy')}
                              </button>
                              <button
                                type='button'
                                title='下载'
                                onClick={(event) => {
                                  event.stopPropagation()
                                  unsupported()
                                }}
                                className='rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                              >
                                <MaterialIcon name='download' size={18} />
                              </button>
                              <button
                                type='button'
                                title={t('common.more')}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  unsupported()
                                }}
                                className='rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                              >
                                <MaterialIcon name='more_vert' size={18} />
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
                  const badge = LEVEL_BADGE[levelOf(file)]
                  const glyph = EXT_ICON[file.ext]
                  const active = file.id === selectedId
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
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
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
              <span>{t('files.assetCount', { count: visible.length })}</span>
              <span className='text-secondary'>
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

      <Sheet
        open={policyOpen && Boolean(selected)}
        onClose={closePolicy}
        title={t('files.policy')}
        description={t('files.policyHint')}
        className='max-w-[480px]'
        footer={
          selected ? (
            <div className='flex items-center justify-between gap-space-sm'>
              <button
                type='button'
                onClick={() => setDraft(defaultPolicy(selected.level))}
                className='font-body-sm text-foreground-muted-light underline-offset-4 hover:text-on-surface hover:underline'
              >
                {t('files.restoreParent')}
              </button>
              <div className='flex items-center gap-space-sm'>
                <Button variant='outline' onClick={closePolicy}>
                  {t('common.cancel')}
                </Button>
                <Button
                  variant='brand'
                  onClick={() => {
                    setPolicies((current) => ({
                      ...current,
                      [selected.id]: draft,
                    }))
                    toast.success('权限策略已保存在本地演示，未写入服务器。')
                    closePolicy()
                  }}
                >
                  {t('files.savePolicy')}
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {selected ? (
          <div className='space-y-space-md'>
            <div className='space-y-2 rounded-lg border border-border-light/60 bg-surface-subtle-light p-3'>
              <div className='flex items-start gap-2.5'>
                <span
                  className={cn(
                    'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded',
                    EXT_ICON[selected.ext].className
                  )}
                >
                  <MaterialIcon
                    name={EXT_ICON[selected.ext].icon}
                    size={18}
                  />
                </span>
                <div className='min-w-0 flex-1'>
                  <div className='truncate font-body-md-medium text-on-surface'>
                    {selected.name}
                  </div>
                  <div className='mt-0.5 flex gap-3 font-code-sm text-[11px] text-foreground-muted-light'>
                    <span>
                      {t('files.size')}: {selected.size}
                    </span>
                    <span>{selected.owner}</span>
                  </div>
                </div>
              </div>
              <div className='flex items-center justify-between border-t border-border-light/60 pt-2 font-label-sm text-foreground-muted-light'>
                <span>{t('files.hash')}</span>
                <span className='rounded border border-border-light bg-surface-container-lowest px-1.5 py-0.5 font-code-sm text-[11px] text-on-surface'>
                  {selected.hash}
                </span>
              </div>
            </div>

            <div className='space-y-space-xs'>
              <span className='block font-label-sm tracking-wider text-foreground-muted-light uppercase'>
                {t('files.levelMatrix')}
              </span>
              <div className='space-y-2'>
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
                          setDraft((current) => ({
                            ...current,
                            level: item.id,
                          }))
                        }
                        className='mt-1 accent-secondary'
                      />
                      <span className='min-w-0 flex-1'>
                        <span className='flex w-full items-center gap-2'>
                          <span
                            className={cn(
                              'font-body-md-medium',
                              active ? 'text-secondary' : 'text-on-surface'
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
                        <span className='mt-0.5 block font-label-sm text-foreground-muted-light'>
                          {item.body}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>

            <div className='space-y-space-sm border-t border-border-light/60 pt-space-sm'>
              <span className='block font-label-sm tracking-wider text-foreground-muted-light uppercase'>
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
                  <button
                    type='button'
                    role='switch'
                    aria-checked={draft[item.key]}
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        [item.key]: !current[item.key],
                      }))
                    }
                    className={cn(
                      'flex h-5 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors',
                      draft[item.key]
                        ? 'justify-end bg-secondary'
                        : 'justify-start bg-border'
                    )}
                  >
                    <span className='h-4 w-4 rounded-full bg-white shadow-sm' />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyPanel
            icon='policy'
            title={t('files.policy')}
            description={t('files.emptyPolicy')}
          />
        )}
      </Sheet>
    </div>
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
        'flex h-7 w-7 items-center justify-center rounded-lg',
        tone === 'plain' && 'bg-surface-container-low text-secondary',
        tone === 'warn' && 'bg-status-warning-bg-light text-status-warning',
        tone === 'info' && 'bg-status-info-bg-light text-status-info'
      )}
    >
      <MaterialIcon name={name} size={18} />
    </span>
  )
}
