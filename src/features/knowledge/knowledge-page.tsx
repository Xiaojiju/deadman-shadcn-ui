import { useMemo, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import {
  ScrollTable,
  StickyActionTd,
  StickyActionTh,
  TableTd,
  TableTh,
} from '@/components/business/scroll-table'
import {
  defaultPolicy,
  KNOWLEDGE_DOCS,
  SPACE_GROUPS,
  type AccessPolicy,
  type KnowledgeDoc,
  type KnowledgeLevel,
  type KnowledgeSpace,
  type PolicyAction,
  type PolicyScope,
} from '@/features/knowledge/demo-data'

const PAGE_SIZE = 5

const LEVEL_FILTERS: Array<KnowledgeLevel | 'all'> = [
  'all',
  'L1',
  'L2',
  'L3',
  'L4',
  'L5',
]

/** 列表密级药丸：颜色跟 L1–L5 走，文案仍用文档自己的 level。 */
const LEVEL_PILL: Record<KnowledgeLevel, { icon: string; className: string }> = {
  L1: {
    icon: 'public',
    className:
      'border-border-light bg-surface-subtle-light text-foreground-muted-light',
  },
  L2: {
    icon: 'groups',
    className: 'border-secondary/20 bg-secondary-fixed/50 text-secondary',
  },
  L3: {
    icon: 'corporate_fare',
    className: 'border-status-info/20 bg-status-info-bg-light text-status-info',
  },
  L4: {
    icon: 'shield',
    className:
      'border-status-warning/20 bg-status-warning-bg-light text-status-warning',
  },
  L5: {
    icon: 'gavel',
    className:
      'border-status-destructive/30 bg-status-destructive-bg-light text-status-destructive',
  },
}

const SCOPE_CARDS: {
  id: PolicyScope
  title: string
  hint: string
}[] = [
  { id: 'public', title: '公开', hint: '空间内全部 48 名成员' },
  { id: 'department', title: '指定部门', hint: '按组织架构树挂靠授权' },
  { id: 'whitelist', title: '指定角色白名单', hint: '架构委、安全特权组' },
  { id: 'person', title: '单人特别授权', hint: '通过员工工号点对点赋权' },
]

const MATRIX_ROWS: {
  key: PolicyAction
  icon: string
  label: string
  note: string
  danger?: boolean
  roleLocked?: boolean
  memberLocked?: boolean
}[] = [
  {
    key: 'view',
    icon: 'visibility',
    label: '只读查看 (View)',
    note: '在线渲染与元数据查阅',
    roleLocked: true,
  },
  {
    key: 'comment',
    icon: 'chat',
    label: '评论与批注 (Comment)',
    note: '行内段落高亮留痕评论',
    memberLocked: true,
  },
  {
    key: 'edit',
    icon: 'edit_note',
    label: '协同编辑 (Edit)',
    note: '需记录 Git/版本变更树',
    memberLocked: true,
  },
  {
    key: 'export',
    icon: 'file_download_off',
    label: '导出与下载 (Export)',
    note: '严格防泄密，建议关闭离线副本',
    danger: true,
    memberLocked: true,
  },
]

const SPACE_ICONS = [
  'memory',
  'folder_managed',
  'security',
  'auto_stories',
  'groups',
  'database',
] as const

const CATEGORIES = [
  { id: 'rd', label: '产研与技术空间' },
  { id: 'ops', label: '核心运营与业务' },
  { id: 'public', label: '公共与通识类' },
  { id: 'secret', label: '高密董事会与财务' },
] as const

const VISIBILITY = [
  {
    id: 'L2' as const,
    icon: 'public',
    label: '全员公开 (L2)',
    hint: '内部所有已认证员工均可查阅并订阅更新',
  },
  {
    id: 'L3' as const,
    icon: 'corporate_fare',
    label: '部门受控 (L3)',
    hint: '仅限指定所属组织架构树及子团队访问',
  },
  {
    id: 'L4' as const,
    icon: 'lock',
    label: '白名单密级 (L4)',
    hint: '严苛限定特定名单，需申请或负责人审批',
  },
]

const LEVEL_BANNER: Record<KnowledgeLevel, string> = {
  L1: 'L1 内部公开',
  L2: 'L2 全员公开',
  L3: 'L3 部门级受限',
  L4: 'L4 白名单密级',
  L5: 'L5 绝密管控',
}

const EXTRA_ROLES = ['SEC_AUDIT', 'DBA_ONCALL', 'FIN_CONTROLLER']
const EXTRA_DEPTS = ['数据安全组', '财务共享中心', '平台网关组']

export function KnowledgePage() {
  const { t } = useTranslation()
  const [groups, setGroups] = useState(SPACE_GROUPS)
  const [docs, setDocs] = useState(KNOWLEDGE_DOCS)
  const [spaceId, setSpaceId] = useState('arch')
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'list' | 'tree'>('list')
  const [query, setQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState<KnowledgeLevel | 'all'>('all')
  const [filterOpen, setFilterOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string[]>(['db-rotation'])
  const [policyDoc, setPolicyDoc] = useState<KnowledgeDoc | null>(null)
  const [policies, setPolicies] = useState<Record<string, AccessPolicy>>({})
  const [policyNote, setPolicyNote] = useState('')

  const allSpaces = groups.flatMap((group) => group.spaces)
  const space = allSpaces.find((item) => item.id === spaceId) ?? allSpaces[0]
  const spaceDocs = docs.filter((doc) => doc.spaceId === space.id)
  const visibleDocs = spaceDocs.filter((doc) => {
    if (levelFilter !== 'all' && doc.levelCode !== levelFilter) return false
    const keyword = query.trim()
    if (!keyword) return true
    return `${doc.title} ${doc.summary} ${doc.owner} ${doc.level}`.includes(
      keyword
    )
  })
  const pageCount = Math.max(1, Math.ceil(visibleDocs.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageDocs = visibleDocs.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  )

  function openPolicy(doc: KnowledgeDoc) {
    setPolicyDoc(doc)
    setPolicies((current) =>
      current[doc.id] ? current : { ...current, [doc.id]: defaultPolicy(doc.levelCode) }
    )
  }

  return (
    <div className='space-y-space-lg'>
      <div className='flex flex-col justify-between gap-space-md md:flex-row md:items-center'>
        <div>
          <h1 className='flex flex-wrap items-center gap-space-sm font-headline-xl tracking-tight text-on-surface'>
            <span>企业知识库</span>
            <span className='rounded bg-secondary-fixed/50 px-2 py-0.5 font-code-sm font-medium text-secondary'>
              {t('knowledge.badge')}
            </span>
            <DemoMark />
          </h1>
          <p className='mt-0.5 font-body-sm text-foreground-muted-light'>
            汇聚企业核心业务知识资产、产研文档与合规制度库，支持多空间隔离与按需授权。清单、策略与新建空间都只留在本地演示。
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-space-sm'>
          <label className='relative w-64 md:w-72'>
            <MaterialIcon
              name='search'
              size={18}
              className='pointer-events-none absolute top-2.5 left-3 text-foreground-muted-light'
            />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
              placeholder='搜索文档、标题或拼音标签...'
              className='h-9 w-full rounded-lg border border-border-light bg-surface-container-lowest pr-12 pl-9 font-body-sm shadow-xs outline-none focus:border-secondary focus:ring-1 focus:ring-secondary'
            />
            <kbd className='absolute top-2 right-2.5 rounded border border-border-light/60 bg-surface-subtle-light px-1.5 py-0.5 font-code-sm text-[10px] text-foreground-muted-light'>
              ⌘F
            </kbd>
          </label>
          <Button variant='outline' onClick={() => setOpen(true)}>
            <MaterialIcon name='create_new_folder' size={18} />
            {t('knowledge.newSpace')}
          </Button>
          <Button
            className='bg-secondary text-on-secondary hover:bg-secondary-container'
            onClick={() => {
              const doc: KnowledgeDoc = {
                id: `local-${docs.length + 1}`,
                spaceId: space.id,
                title: '未命名制度草稿（本地演示）',
                summary: '在本地列表中新增的演示文档，未写入服务器。',
                level: '部门受控 (L3)',
                levelCode: 'L3',
                heat: 0,
                owner: '当前用户',
                status: '已发布',
                glyph: 'draft',
                docCode: `DOC-LOCAL-${docs.length + 1}`,
                version: 'v0.1',
              }
              setDocs((current) => [doc, ...current])
              setPage(1)
            }}
          >
            <MaterialIcon name='add' size={18} />
            新建文档/制度
          </Button>
        </div>
      </div>

      <div className='grid grid-cols-2 gap-space-md lg:grid-cols-4'>
        <Metric
          label='知识空间数'
          value='18'
          unit='个空间'
          meta='本月新增 2 个'
          metaClass='text-status-success'
          metaIcon='trending_up'
          glyph='folder_copy'
          glyphClass='bg-surface-container-low text-secondary'
        />
        <Metric
          label='沉淀文档数'
          value='5,420'
          unit='篇'
          meta='近7天沉淀 +128 篇'
          metaClass='text-status-info'
          metaIcon='history_edu'
          glyph='description'
          glyphClass='bg-status-info-bg-light text-status-info'
        />
        <Metric
          label='今日阅读与检索'
          value='28,910'
          unit='次'
          meta='活跃峰值 14:00-16:00'
          metaClass='text-secondary'
          metaIcon='query_stats'
          glyph='insights'
          glyphClass='bg-secondary-fixed/40 text-secondary'
        />
        <Metric
          label='权限分级覆盖率'
          value='100%'
          extra={
            <span className='rounded bg-status-success-bg-light px-1.5 py-0.5 font-label-sm text-[11px] font-medium text-status-success'>
              零信任
            </span>
          }
          meta='动态水印与日志全受控'
          metaClass='text-foreground-muted-light'
          metaIcon='verified_user'
          glyph='shield'
          glyphClass='bg-status-success-bg-light text-status-success'
        />
      </div>

      <div className='flex flex-col items-start gap-space-lg lg:flex-row'>
        <aside className='w-full shrink-0 space-y-space-md lg:w-64'>
          <div className='rounded-lg border border-border-light/70 bg-surface-container-lowest p-space-sm shadow-xs'>
            <div className='flex items-center justify-between px-space-sm py-2'>
              <span className='font-label-sm font-semibold tracking-wider text-foreground-muted-light uppercase'>
                {t('knowledge.catalog')}
              </span>
              <MaterialIcon
                name='tune'
                size={16}
                className='text-foreground-muted-light'
              />
            </div>
            <nav className='mt-1 space-y-1'>
              {groups.map((group) => {
                const active = group.spaces.some((item) => item.id === space.id)
                return (
                  <div key={group.id} className='space-y-0.5 pt-1 first:pt-0'>
                    <div
                      className={cn(
                        'flex w-full items-center justify-between rounded-md px-2.5 py-1.5',
                        active
                          ? 'bg-secondary-fixed font-medium text-on-secondary-fixed'
                          : 'text-on-surface-variant'
                      )}
                    >
                      <span className='flex min-w-0 items-center gap-2'>
                        <MaterialIcon
                          name={active ? 'folder_open' : group.icon}
                          size={18}
                          className={
                            group.secret
                              ? 'text-status-warning'
                              : active
                                ? 'text-secondary'
                                : 'text-foreground-muted-light'
                          }
                        />
                        <span className='truncate font-body-md'>{group.title}</span>
                      </span>
                      {group.secret ? (
                        <span className='rounded bg-status-warning-bg-light px-1.5 py-0.5 font-label-sm text-[10px] font-medium text-status-warning'>
                          L5特密
                        </span>
                      ) : (
                        <span
                          className={cn(
                            'font-code-sm text-[11px]',
                            active
                              ? 'rounded bg-surface-container-lowest/80 px-1.5 py-0.5 font-semibold text-secondary'
                              : 'text-foreground-muted-light'
                          )}
                        >
                          {group.count}
                        </span>
                      )}
                    </div>
                    <div
                      className={cn(
                        'space-y-0.5 pl-7',
                        active && 'my-1 ml-3.5 border-l-2 border-secondary/30 pl-2'
                      )}
                    >
                      {group.spaces.map((item) => (
                        <button
                          key={item.id}
                          type='button'
                          onClick={() => {
                            setSpaceId(item.id)
                            setPage(1)
                          }}
                          className={cn(
                            'flex w-full items-center justify-between rounded px-2 py-1 text-left font-body-sm',
                            item.id === space.id
                              ? 'bg-surface-container-low font-medium text-secondary'
                              : 'text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                          )}
                        >
                          <span className='truncate'>{item.name}</span>
                          {item.level === 'L5' ? (
                            <MaterialIcon name='key' size={14} />
                          ) : null}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </nav>
          </div>
          <div className='rounded-lg border border-border-light/70 bg-surface-container-lowest p-space-md shadow-xs'>
            <div className='mb-2 flex items-center justify-between'>
              <span className='font-label-sm font-medium text-foreground-muted-light'>
                知识存储用量
              </span>
              <span className='font-code-sm font-semibold text-on-surface'>
                68.4 GB{' '}
                <span className='font-normal text-foreground-muted-light'>
                  / 200 GB
                </span>
              </span>
            </div>
            <div className='h-1.5 overflow-hidden rounded-full bg-surface-subtle-light'>
              <div className='h-full w-[34%] rounded-full bg-secondary' />
            </div>
            <div className='mt-3 flex items-center justify-between font-label-sm text-[11px] text-foreground-muted-light'>
              <span className='inline-flex items-center gap-1'>
                <span className='size-1.5 rounded-full bg-status-success' />
                自动多副本异地容灾
              </span>
              <span className='text-secondary'>扩容申请</span>
            </div>
          </div>
        </aside>

        <div className='w-full min-w-0 flex-1 space-y-space-md'>
          <section className='relative overflow-hidden rounded-lg border border-border-light/70 bg-surface-container-lowest p-space-lg shadow-xs'>
            <div className='pointer-events-none absolute -right-10 -bottom-10 size-44 rounded-full bg-secondary-fixed/30 blur-2xl' />
            <div className='relative z-10 flex flex-col justify-between gap-space-md sm:flex-row sm:items-center'>
              <div className='flex items-start gap-space-md'>
                <div className='flex size-12 shrink-0 items-center justify-center rounded-lg bg-secondary/10 text-secondary'>
                  <MaterialIcon name={space.icon} size={28} />
                </div>
                <div>
                  <div className='flex flex-wrap items-center gap-space-sm'>
                    <h2 className='font-headline-md font-semibold text-on-surface'>
                      {space.name}
                    </h2>
                    <span className='rounded bg-secondary-fixed px-2 py-0.5 font-label-sm text-[11px] font-medium text-on-secondary-fixed'>
                      {space.levelLabel || LEVEL_BANNER[space.level]}
                    </span>
                    <span className='rounded border border-border-light/60 bg-surface-subtle-light px-2 py-0.5 font-label-sm text-[11px] text-foreground-muted-light'>
                      {space.hint}
                    </span>
                  </div>
                  <p className='mt-1 font-body-sm text-foreground-muted-light'>
                    {space.desc ?? space.hint}
                  </p>
                  <div className='mt-3 flex flex-wrap items-center gap-space-md font-body-sm text-[12px] text-foreground-muted-light'>
                    {space.members ? (
                      <span className='inline-flex items-center gap-1'>
                        <MaterialIcon name='group' size={15} />
                        协同成员：
                        <strong className='font-medium text-on-surface'>
                          {space.members}
                        </strong>
                      </span>
                    ) : null}
                    {space.owner ? (
                      <span className='inline-flex items-center gap-1'>
                        <MaterialIcon name='manage_accounts' size={15} />
                        空间主理人：
                        <strong className='font-medium text-on-surface'>
                          {space.owner}
                        </strong>
                      </span>
                    ) : null}
                    <span className='inline-flex items-center gap-1'>
                      <MaterialIcon
                        name='lock_open'
                        size={15}
                        className='text-status-success'
                      />
                      零信任审计已启用
                    </span>
                  </div>
                </div>
              </div>
              <div className='flex shrink-0 items-center gap-2'>
                <Button variant='outline' size='sm'>
                  <MaterialIcon name='share' size={16} />
                  空间分享
                </Button>
                <Button
                  variant='outline'
                  size='sm'
                  className='border-secondary text-secondary'
                  disabled={spaceDocs.length === 0}
                  title={
                    spaceDocs.length === 0
                      ? '当前空间还没有文档，无法配置访问策略'
                      : '打开当前文档的访问策略'
                  }
                  onClick={() => {
                    const target =
                      spaceDocs.find((doc) => selected.includes(doc.id)) ??
                      spaceDocs.find((doc) => doc.secret) ??
                      spaceDocs[0]
                    if (target) openPolicy(target)
                  }}
                >
                  <MaterialIcon name='admin_panel_settings' size={16} />
                  空间权限配置
                </Button>
              </div>
            </div>
          </section>

          <section className='overflow-hidden rounded-lg border border-border-light/70 bg-surface-container-lowest shadow-xs'>
            <div className='flex flex-col justify-between gap-space-sm border-b border-border-light/60 bg-surface-subtle-light/40 px-space-md py-3 sm:flex-row sm:items-center'>
              <div className='flex items-center gap-space-sm'>
                <span className='font-headline-sm font-semibold text-on-surface'>
                  {t('knowledge.docList')}
                </span>
                <span className='rounded border border-border-light/60 bg-surface-container-lowest px-2 py-0.5 font-code-sm text-foreground-muted-light'>
                  共 {spaceDocs.length} 篇核心规约
                </span>
              </div>
              <div className='flex items-center gap-2'>
                <div className='inline-flex rounded-md border border-border-light bg-surface-container-lowest p-0.5'>
                  <Chip active={view === 'list'} onClick={() => setView('list')}>
                    <MaterialIcon name='list' size={15} /> 列表
                  </Chip>
                  <Chip active={view === 'tree'} onClick={() => setView('tree')}>
                    <MaterialIcon name='account_tree' size={15} /> 目录树
                  </Chip>
                </div>
                <div className='relative'>
                  <button
                    type='button'
                    className='inline-flex h-7 items-center gap-1 rounded border border-border-light px-2 font-label-sm text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                    onClick={() => setFilterOpen((value) => !value)}
                  >
                    <MaterialIcon name='filter_list' size={15} />
                    权限层级筛选
                    {levelFilter !== 'all' ? ` · ${levelFilter}` : ''}
                  </button>
                  {filterOpen ? (
                    <div className='absolute right-0 z-20 mt-1 w-36 rounded-lg border border-border-light bg-surface-container-lowest p-1 shadow-md'>
                      {LEVEL_FILTERS.map((item) => (
                        <button
                          key={item}
                          type='button'
                          className={cn(
                            'block w-full rounded px-2 py-1 text-left font-label-sm',
                            levelFilter === item
                              ? 'bg-secondary-fixed text-on-secondary-fixed'
                              : 'text-on-surface hover:bg-surface-subtle-light'
                          )}
                          onClick={() => {
                            setLevelFilter(item)
                            setFilterOpen(false)
                            setPage(1)
                          }}
                        >
                          {item === 'all' ? '全部密级' : item}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {visibleDocs.length === 0 ? (
              <div className='p-space-md'>
                <EmptyPanel
                  dense
                  icon='menu_book'
                  title='当前空间没有匹配的文档'
                  description='换一个知识空间、密级或清空搜索。列表来自本地演示数据。'
                />
              </div>
            ) : view === 'tree' ? (
              <ul className='border-l-2 border-secondary/30 px-space-md py-2 pl-6'>
                {visibleDocs.map((doc) => (
                  <li key={doc.id} className='py-2'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <MaterialIcon
                        name={doc.glyph}
                        size={18}
                        className={
                          doc.secret ? 'text-status-destructive' : 'text-secondary'
                        }
                      />
                      <span className='font-body-md-medium'>{doc.title}</span>
                      <LevelPill doc={doc} />
                    </div>
                    <p className='mt-0.5 font-body-sm text-foreground-muted-light'>
                      {doc.summary}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <ScrollTable minWidth={1080} className='rounded-none border-0'>
                  <thead>
                    <tr>
                      <TableTh className='w-10'>
                        <Checkbox
                          checked={
                            pageDocs.length > 0 &&
                            pageDocs.every((doc) => selected.includes(doc.id))
                          }
                          onCheckedChange={(value) => {
                            const ids = pageDocs.map((doc) => doc.id)
                            setSelected((current) =>
                              value
                                ? [...new Set([...current, ...ids])]
                                : current.filter((id) => !ids.includes(id))
                            )
                          }}
                          aria-label='选择本页文档'
                        />
                      </TableTh>
                      <TableTh>文档标题与规约描述</TableTh>
                      <TableTh>安全授权层级</TableTh>
                      <TableTh className='text-right'>热度/阅读</TableTh>
                      <TableTh>维护者</TableTh>
                      <TableTh>状态</TableTh>
                      <StickyActionTh className='text-right'>操作</StickyActionTh>
                    </tr>
                  </thead>
                  <tbody className='font-body-sm'>
                    {pageDocs.map((doc) => {
                      const checked = selected.includes(doc.id)
                      return (
                        <tr
                          key={doc.id}
                          className={cn(
                            'transition-colors',
                            doc.secret && checked
                              ? 'bg-status-destructive-bg-light/30'
                              : 'hover:bg-surface-subtle-light/60'
                          )}
                        >
                          <TableTd className='w-10'>
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(value) =>
                                setSelected((current) =>
                                  value
                                    ? [...current, doc.id]
                                    : current.filter((id) => id !== doc.id)
                                )
                              }
                              aria-label={`选择 ${doc.title}`}
                            />
                          </TableTd>
                          <TableTd className='max-w-md whitespace-normal'>
                            <div className='flex items-start gap-2'>
                              <MaterialIcon
                                name={doc.glyph}
                                size={20}
                                className={
                                  doc.secret
                                    ? 'mt-0.5 text-status-destructive'
                                    : 'mt-0.5 text-secondary'
                                }
                              />
                              <div className='min-w-0'>
                                <div className='flex items-center gap-1.5'>
                                  <Link
                                    to='/knowledge/preview'
                                    className={cn(
                                      'truncate font-body-md-medium hover:underline',
                                      doc.secret
                                        ? 'text-on-surface hover:text-status-destructive'
                                        : 'text-on-surface hover:text-secondary'
                                    )}
                                  >
                                    {doc.title}
                                  </Link>
                                  {doc.secret ? (
                                    <span className='rounded bg-status-destructive px-1 py-0.5 font-label-sm text-[10px] font-bold text-on-error uppercase'>
                                      绝密
                                    </span>
                                  ) : null}
                                </div>
                                <p className='mt-0.5 truncate font-label-sm text-[11px] text-foreground-muted-light'>
                                  {doc.summary}
                                </p>
                              </div>
                            </div>
                          </TableTd>
                          <TableTd>
                            <LevelPill doc={doc} />
                          </TableTd>
                          <TableTd className='text-right font-code-sm text-foreground-muted-light'>
                            {doc.heat.toLocaleString()}
                          </TableTd>
                          <TableTd>
                            <span className='inline-flex items-center gap-1.5'>
                              <span
                                className={cn(
                                  'flex size-5 items-center justify-center rounded-full border font-label-sm text-[10px]',
                                  doc.secret
                                    ? 'border-status-destructive/20 bg-status-destructive-bg-light font-bold text-status-destructive'
                                    : 'border-border-light bg-surface-subtle-light text-on-surface'
                                )}
                              >
                                {doc.owner.slice(0, 1)}
                              </span>
                              <span
                                className={cn(
                                  'text-[12px] text-foreground-muted-light',
                                  doc.secret && 'font-mono'
                                )}
                              >
                                {doc.owner}
                              </span>
                            </span>
                          </TableTd>
                          <TableTd>
                            {doc.status === '受保护' ? (
                              <span className='inline-flex items-center gap-1 rounded bg-status-warning-bg-light px-2 py-0.5 font-label-sm text-[11px] font-medium text-status-warning'>
                                <MaterialIcon name='security' size={12} />
                                受保护
                              </span>
                            ) : (
                              <span className='inline-flex items-center gap-1 rounded bg-status-success-bg-light px-2 py-0.5 font-label-sm text-[11px] font-medium text-status-success'>
                                <span className='size-1.5 rounded-full bg-status-success' />
                                已发布
                              </span>
                            )}
                          </TableTd>
                          <StickyActionTd className='text-right'>
                            <div className='inline-flex items-center justify-end gap-1'>
                              {doc.secret && checked ? (
                                <button
                                  type='button'
                                  className='inline-flex items-center gap-1 rounded bg-secondary px-2 py-1 font-label-sm text-on-secondary shadow-xs hover:bg-secondary-container'
                                  onClick={() => openPolicy(doc)}
                                >
                                  <MaterialIcon name='security' size={15} />
                                  管控策略
                                </button>
                              ) : (
                                <IconAction
                                  name='lock_reset'
                                  label='配置权限'
                                  onClick={() => openPolicy(doc)}
                                />
                              )}
                              <Link
                                to='/knowledge/preview'
                                title={t('knowledge.openPreview')}
                                className='rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-secondary'
                              >
                                <MaterialIcon name='visibility' size={18} />
                              </Link>
                              <Link
                                to='/knowledge/editor'
                                title={t('knowledge.openEditor')}
                                className='rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                              >
                                <MaterialIcon name='edit' size={18} />
                              </Link>
                            </div>
                          </StickyActionTd>
                        </tr>
                      )
                    })}
                  </tbody>
              </ScrollTable>
            )}

            <div className='flex flex-wrap items-center justify-between gap-2 border-t border-border-light/60 bg-surface-container-lowest px-space-md py-2.5 font-body-sm text-foreground-muted-light'>
              <div className='flex flex-wrap items-center gap-2'>
                <span>
                  {visibleDocs.length === 0
                    ? '没有可显示的文档'
                    : `显示 ${(safePage - 1) * PAGE_SIZE + 1} 至 ${Math.min(safePage * PAGE_SIZE, visibleDocs.length)} 篇，共 ${visibleDocs.length} 篇`}
                </span>
                <span className='text-outline'>|</span>
                <span className='text-[12px]'>
                  {policyNote || '全部文档已被企业 DLP 安全审计链跟踪 · 本地演示'}
                </span>
              </div>
              <div className='flex items-center gap-1'>
                <button
                  type='button'
                  disabled={safePage <= 1}
                  className='rounded border border-border-light/60 px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50'
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  上一页
                </button>
                <span className='rounded bg-secondary-fixed px-2 py-1 font-medium text-on-secondary-fixed'>
                  {safePage}
                </span>
                <button
                  type='button'
                  disabled={safePage >= pageCount}
                  className='rounded border border-border-light/60 px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50'
                  onClick={() => setPage((value) => value + 1)}
                >
                  下一页
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      <NewSpaceDialog
        open={open}
        onClose={() => setOpen(false)}
        onCreate={(groupId, created) => {
          setGroups((current) =>
            current.map((group) =>
              group.id === groupId
                ? {
                    ...group,
                    count: group.count + 1,
                    spaces: [created, ...group.spaces],
                  }
                : group
            )
          )
          setSpaceId(created.id)
          setPage(1)
          setOpen(false)
        }}
      />

      <AccessPolicyDialog
        key={policyDoc?.id ?? 'closed'}
        doc={policyDoc}
        policy={policyDoc ? policies[policyDoc.id] : undefined}
        onClose={() => setPolicyDoc(null)}
        onApply={(next) => {
          if (!policyDoc) return
          setPolicies((current) => ({ ...current, [policyDoc.id]: next }))
          setPolicyNote(
            `「${policyDoc.title}」的权限策略已套用到本地演示，未写入服务器。`
          )
          setPolicyDoc(null)
        }}
      />
    </div>
  )
}

function Metric({
  label,
  value,
  unit,
  extra,
  meta,
  metaClass,
  metaIcon,
  glyph,
  glyphClass,
}: {
  label: string
  value: string
  unit?: string
  extra?: ReactNode
  meta: string
  metaClass: string
  metaIcon: string
  glyph: string
  glyphClass: string
}) {
  return (
    <article className='flex items-center justify-between rounded-lg border border-border-light/70 bg-surface-container-lowest p-space-md shadow-xs'>
      <div>
        <div className='mb-1 font-label-sm text-foreground-muted-light'>{label}</div>
        <div className='flex items-baseline gap-1.5'>
          <span className='font-headline-lg font-semibold text-on-surface'>{value}</span>
          {unit ? (
            <span className='font-body-sm text-foreground-muted-light'>{unit}</span>
          ) : null}
          {extra}
        </div>
        <div
          className={cn(
            'mt-1 flex items-center gap-0.5 font-label-sm text-[11px]',
            metaClass
          )}
        >
          <MaterialIcon name={metaIcon} size={13} />
          <span>{meta}</span>
        </div>
      </div>
      <div
        className={cn(
          'flex size-10 items-center justify-center rounded-lg',
          glyphClass
        )}
      >
        <MaterialIcon name={glyph} size={22} />
      </div>
    </article>
  )
}

function LevelPill({ doc }: { doc: KnowledgeDoc }) {
  const tone = LEVEL_PILL[doc.levelCode]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-label-sm text-[11px]',
        tone.className,
        doc.levelCode === 'L5' && 'font-medium'
      )}
    >
      <MaterialIcon name={tone.icon} size={13} />
      <span>{doc.level}</span>
    </span>
  )
}

function IconAction({
  name,
  label,
  onClick,
}: {
  name: string
  label: string
  onClick: () => void
}) {
  return (
    <button
      type='button'
      title={label}
      aria-label={label}
      className='rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-secondary'
      onClick={onClick}
    >
      <MaterialIcon name={name} size={18} />
    </button>
  )
}

function Chip({
  active,
  onClick,
  children,
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 rounded px-2 py-1 font-label-sm',
        active
          ? 'bg-surface-subtle-light font-medium text-on-surface'
          : 'text-foreground-muted-light hover:text-on-surface'
      )}
    >
      {children}
    </button>
  )
}

function NewSpaceDialog({
  open,
  onClose,
  onCreate,
}: {
  open: boolean
  onClose: () => void
  onCreate: (groupId: string, space: KnowledgeSpace) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [keySuffix, setKeySuffix] = useState('')
  const [desc, setDesc] = useState('')
  const [level, setLevel] = useState<(typeof VISIBILITY)[number]['id']>('L3')
  const [icon, setIcon] = useState<(typeof SPACE_ICONS)[number]>('memory')
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]['id']>('rd')
  const [depts, setDepts] = useState(['技术研发部', '架构委员会'])
  const [watermark, setWatermark] = useState(true)
  const [blockShare, setBlockShare] = useState(true)

  const categoryLabel =
    CATEGORIES.find((item) => item.id === category)?.label ?? '产研与技术空间'

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title='新建知识空间'
      className='max-w-2xl rounded-2xl'
      headerClassName='border-0 px-6 pt-6 pb-2'
      bodyClassName='px-6 py-2'
      footerClassName='justify-between bg-surface-subtle-light/70 px-6 py-4'
      leading={
        <span className='flex size-8 items-center justify-center rounded-lg bg-secondary-fixed text-secondary'>
          <MaterialIcon name='auto_stories' size={20} />
        </span>
      }
      description='创建独立的团队知识沉淀与制度库，支持多级可见性隔离与防泄密权限配置。保存仅发生在本地演示列表。'
      footer={
        <>
          <span className='mr-auto hidden items-center gap-1.5 font-label-sm text-foreground-muted-light sm:inline-flex'>
            <MaterialIcon name='lightbulb' size={16} className='text-status-warning' />
            空间创建后可随时在空间安全设置中细化成员读写与导出权限
          </span>
          <div className='flex items-center gap-2'>
          <Button variant='ghost' onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            className='bg-secondary text-on-secondary hover:bg-secondary-container'
            onClick={() => {
              if (!name.trim() || !keySuffix.trim()) return
              onCreate(category, {
                id: `local-${Date.now()}`,
                name: name.trim(),
                category: categoryLabel,
                level,
                count: 0,
                hint: `SPACE-${keySuffix.trim().toUpperCase()}`,
                desc:
                  desc.trim() ||
                  `本地演示新建的知识空间。${watermark ? '已开启动态水印。' : ''}${blockShare ? '已禁止匿名外链。' : ''}`,
                members: '1 人',
                owner: '当前用户',
                icon,
                levelLabel: LEVEL_BANNER[level],
              })
              setName('')
              setKeySuffix('')
              setDesc('')
            }}
          >
            <MaterialIcon name='add_circle' size={18} />
            {t('knowledge.createNow')}
          </Button>
          </div>
        </>
      }
    >
      <div className='space-y-6'>
        <section className='space-y-4'>
          <div className='flex items-center justify-between'>
            <SectionTitle>基本信息</SectionTitle>
            <span className='font-label-sm text-foreground-muted-light'>
              标 * 为必填项
            </span>
          </div>
          <label className='block space-y-1.5'>
            <span className='flex justify-between font-label-md'>
              <span>
                空间名称 <span className='text-status-destructive'>*</span>
              </span>
              <span className='font-code-sm text-foreground-muted-light'>
                {name.length} / 50
              </span>
            </span>
            <Input
              maxLength={50}
              value={name}
              placeholder='请输入知识空间名称，如：产研技术与架构规范'
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className='block space-y-1.5'>
            <span className='font-label-md'>
              空间唯一标识 (Key) <span className='text-status-destructive'>*</span>
            </span>
            <div className='flex overflow-hidden rounded-md bg-surface-subtle-light focus-within:bg-surface-container-lowest focus-within:ring-2 focus-within:ring-secondary/20'>
              <span className='inline-flex items-center px-3 font-code-sm text-foreground-muted-light'>
                SPACE-
              </span>
              <input
                value={keySuffix}
                placeholder='例如 ARCH_STANDARDS'
                onChange={(event) =>
                  setKeySuffix(event.target.value.replace(/\s/g, ''))
                }
                className='h-9 flex-1 bg-transparent px-3 font-code-sm uppercase outline-none'
              />
            </div>
            <p className='flex items-center gap-1 font-label-sm text-foreground-muted-light'>
              <MaterialIcon name='info' size={14} />
              唯一空间标识，用于文档索引、链接分享与 API 引用，创建后建议谨慎修改
            </p>
          </label>
          <div className='space-y-2'>
            <span className='font-label-md'>空间图标与主题标识</span>
            <div className='flex items-center gap-3'>
              <div className='flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary-fixed text-on-secondary-fixed shadow-xs'>
                <MaterialIcon name={icon} size={26} />
              </div>
              <div className='flex flex-1 flex-wrap items-center gap-2 rounded-lg bg-surface-subtle-light p-1.5'>
                {SPACE_ICONS.map((item) => (
                  <button
                    key={item}
                    type='button'
                    title={item}
                    className={cn(
                      'flex size-8 items-center justify-center rounded-md',
                      icon === item
                        ? 'bg-secondary text-on-secondary'
                        : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface'
                    )}
                    onClick={() => setIcon(item)}
                  >
                    <MaterialIcon name={item} size={18} />
                  </button>
                ))}
                <span className='px-1 font-label-sm text-foreground-muted-light'>
                  点选快速定制徽章视觉
                </span>
              </div>
            </div>
          </div>
          <label className='block space-y-1.5'>
            <span className='font-label-md'>
              所属分类 / 目录 <span className='text-status-destructive'>*</span>
            </span>
            <Select
              value={category}
              onValueChange={(value) =>
                setCategory(value as (typeof CATEGORIES)[number]['id'])
              }
            >
              <SelectTrigger className='h-9 w-full rounded-md border border-border-light bg-surface-subtle-light px-3 font-body-md shadow-none focus:bg-surface-container-lowest focus:ring-2 focus:ring-secondary/20'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent position='popper'>
                <SelectGroup>
                  {CATEGORIES.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </label>
          <label className='block space-y-1.5'>
            <span className='flex justify-between font-label-md'>
              空间描述
              <span className='font-code-sm text-foreground-muted-light'>
                {desc.length} / 300
              </span>
            </span>
            <Textarea
              maxLength={300}
              rows={3}
              value={desc}
              placeholder='简要描述该知识空间沉淀的内容范畴、维护团队及适用受众...'
              onChange={(event) => setDesc(event.target.value)}
            />
          </label>
        </section>

        <section className='space-y-4'>
          <div className='flex items-center justify-between'>
            <SectionTitle>权限与安全策略</SectionTitle>
            <span className='inline-flex items-center gap-1 font-label-sm text-status-info'>
              <MaterialIcon name='verified' size={15} />
              受全局 DLP 防泄密策略保护
            </span>
          </div>
          <div className='space-y-2'>
            <span className='font-label-md'>
              默认可见性隔离等级 <span className='text-status-destructive'>*</span>
            </span>
            <div className='grid grid-cols-1 gap-2.5 sm:grid-cols-3'>
              {VISIBILITY.map((item) => {
                const active = level === item.id
                return (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => setLevel(item.id)}
                    className={cn(
                      'rounded-xl p-3 text-left',
                      active
                        ? 'bg-surface-container-high ring-2 ring-secondary'
                        : 'bg-surface-container-low hover:bg-surface-container'
                    )}
                  >
                    <span className='mb-1 flex items-center justify-between gap-2'>
                      <span className='inline-flex items-center gap-1.5 font-body-md-medium'>
                        <MaterialIcon
                          name={item.icon}
                          size={18}
                          className={
                            active
                              ? 'text-secondary'
                              : item.id === 'L4'
                                ? 'text-status-warning'
                                : 'text-foreground-muted-light'
                          }
                        />
                        {item.label}
                      </span>
                      <span
                        className={cn(
                          'flex size-4 items-center justify-center rounded-full',
                          active ? 'bg-secondary' : 'bg-surface-container-lowest'
                        )}
                      >
                        <span
                          className={cn(
                            'size-1.5 rounded-full',
                            active ? 'bg-white' : 'bg-transparent'
                          )}
                        />
                      </span>
                    </span>
                    <p className='font-body-sm leading-snug text-foreground-muted-light'>
                      {item.hint}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>
          {level === 'L3' ? (
            <div className='space-y-2 rounded-xl bg-surface-container-low p-3'>
              <span className='flex items-center gap-1 font-label-sm text-foreground-muted-light'>
                <MaterialIcon name='account_tree' size={15} />
                关联部门范围 (自动同步部门人员名单)：
              </span>
              <div className='flex flex-wrap items-center gap-2'>
                {depts.map((dept) => (
                  <span
                    key={dept}
                    className='inline-flex items-center gap-1 rounded-md bg-surface-container-lowest px-2.5 py-1 font-body-sm shadow-xs'
                  >
                    {dept}
                    <button
                      type='button'
                      aria-label={`移除 ${dept}`}
                      className='text-foreground-muted-light hover:text-on-surface'
                      onClick={() =>
                        setDepts((current) => current.filter((item) => item !== dept))
                      }
                    >
                      <MaterialIcon name='close' size={14} />
                    </button>
                  </span>
                ))}
                <button
                  type='button'
                  className='inline-flex items-center gap-1 rounded-md bg-secondary-fixed px-2.5 py-1 font-label-sm text-on-secondary-fixed'
                  onClick={() => {
                    const next = EXTRA_DEPTS.find((item) => !depts.includes(item))
                    if (next) setDepts((current) => [...current, next])
                  }}
                >
                  <MaterialIcon name='add' size={14} />
                  添加部门节点
                </button>
              </div>
            </div>
          ) : null}
          <div className='space-y-3'>
            <span className='font-label-md'>安全与防泄密限制</span>
            <ToggleRow
              icon='branding_watermark'
              title='全屏动态防泄密光斑与员工工号水印'
              hint='在文档正文、代码块与导出 PDF 中动态嵌入访问者工号与时间戳'
              checked={watermark}
              onChange={setWatermark}
            />
            <ToggleRow
              icon='link_off'
              iconClass='text-status-destructive'
              title='禁止外链公开匿名分享'
              hint='空间内全部子文档强制禁止生成外部公开无需登录的共享链接'
              checked={blockShare}
              onChange={setBlockShare}
            />
          </div>
        </section>
      </div>
    </Dialog>
  )
}

function AccessPolicyDialog({
  doc,
  policy,
  onClose,
  onApply,
}: {
  doc: KnowledgeDoc | null
  policy?: AccessPolicy
  onClose: () => void
  onApply: (policy: AccessPolicy) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<AccessPolicy | null>(null)
  const [logNote, setLogNote] = useState('')
  const active = useMemo(() => {
    if (!doc) return null
    return draft ?? policy ?? defaultPolicy(doc.levelCode)
  }, [doc, draft, policy])

  function patch(next: AccessPolicy) {
    setDraft(next)
  }

  return (
    <Dialog
      open={doc != null && active != null}
      onClose={onClose}
      title='知识库文档访问层级配置'
      className='max-w-2xl'
      headerClassName='bg-surface-subtle-light/30'
      footerClassName='justify-between'
      header={
        <div className='flex items-center gap-space-sm'>
          <span className='flex size-8 shrink-0 items-center justify-center rounded-lg bg-status-destructive-bg-light text-status-destructive'>
            <MaterialIcon name='verified_user' size={20} />
          </span>
          <div>
            <div className='flex items-center gap-2'>
              <h2 className='font-headline-sm font-semibold text-on-surface'>
                知识库文档访问层级配置
              </h2>
              <span className='rounded bg-status-destructive px-1.5 py-0.5 font-code-sm text-[10px] font-bold tracking-wider text-on-error uppercase'>
                {doc?.levelCode ?? 'L5'} 绝密管控
              </span>
            </div>
            <p className='mt-0.5 font-body-sm text-[12px] text-foreground-muted-light'>
              Document Access Policy & Security DLP Matrix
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
              setLogNote('安全策略审计记录为本地演示，未查询审计日志。')
            }
          >
            <MaterialIcon name='history' size={15} />
            安全策略审计记录 (View Logs)
          </button>
          <div className='flex items-center gap-2'>
            <Button variant='outline' onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              className='bg-secondary text-on-secondary hover:bg-secondary-container'
              onClick={() => {
                if (active) onApply(active)
              }}
            >
              <MaterialIcon name='check_circle' size={16} />
              立即应用权限策略
            </Button>
          </div>
        </>
      }
    >
      {doc && active ? (
        <div className='space-y-space-md'>
          <div className='flex items-center justify-between gap-3 rounded-lg border border-border-light/60 bg-surface-container-low p-space-sm font-body-sm'>
            <span className='flex min-w-0 items-center gap-2'>
              <MaterialIcon name='lock' size={18} className='text-secondary' />
              <span className='truncate font-medium text-on-surface'>
                {doc.title}
                {doc.secret ? ' (绝密)' : ''}
              </span>
            </span>
            <span className='shrink-0 font-code-sm text-[11px] text-foreground-muted-light'>
              编码: {doc.docCode}　版本: {doc.version}
            </span>
          </div>

          {/* 可见性四张卡片只改本地 draft，应用后才写回页面状态 */}
          <div className='space-y-2'>
            <div className='flex items-center justify-between gap-2'>
              <SectionTitle>1. 访问可见性范围 (Visibility Scope)</SectionTitle>
              <span className='font-label-sm text-[11px] text-foreground-muted-light'>
                决定谁能检索并进入此文档
              </span>
            </div>
            <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
              {SCOPE_CARDS.map((card) => {
                const selected = active.scope === card.id
                return (
                  <button
                    key={card.id}
                    type='button'
                    onClick={() => patch({ ...active, scope: card.id })}
                    className={cn(
                      'flex flex-col gap-1 rounded-lg p-2.5 text-left',
                      selected
                        ? 'border-2 border-secondary bg-secondary-fixed/20 shadow-xs'
                        : 'border border-border-light hover:border-outline'
                    )}
                  >
                    <span
                      className={cn(
                        'mt-1 size-3.5 rounded-full border',
                        selected
                          ? 'border-secondary bg-secondary shadow-[inset_0_0_0_2px_white]'
                          : 'border-border-light'
                      )}
                    />
                    <span
                      className={cn(
                        'font-label-md',
                        selected ? 'font-semibold text-secondary' : 'text-on-surface'
                      )}
                    >
                      {card.title}
                    </span>
                    <span className='font-label-sm text-[10px] leading-tight text-foreground-muted-light'>
                      {card.hint}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className='flex items-center justify-between gap-2 rounded-lg border border-border-light/60 bg-surface-subtle-light p-2'>
              <div className='flex flex-wrap items-center gap-1.5'>
                <span className='font-label-sm text-[11px] text-foreground-muted-light'>
                  已激活白名单：
                </span>
                {active.roles.map((role) => (
                  <span
                    key={role}
                    className='inline-flex items-center gap-1 rounded border border-border-light bg-surface-container-lowest px-2 py-0.5 font-label-sm text-[11px] shadow-xs'
                  >
                    <MaterialIcon
                      name='admin_panel_settings'
                      size={12}
                      className='text-secondary'
                    />
                    {role} (角色)
                    <button
                      type='button'
                      aria-label={`移除 ${role}`}
                      className='text-foreground-muted-light'
                      onClick={() =>
                        patch({
                          ...active,
                          roles: active.roles.filter((item) => item !== role),
                        })
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <button
                type='button'
                className='inline-flex shrink-0 items-center gap-0.5 font-label-sm text-[11px] text-secondary hover:underline'
                onClick={() => {
                  const next = EXTRA_ROLES.find((role) => !active.roles.includes(role))
                  if (!next) return
                  patch({ ...active, roles: [...active.roles, next] })
                }}
              >
                <MaterialIcon name='add' size={13} />
                添加角色/组
              </button>
            </div>
          </div>

          <div className='space-y-2'>
            <SectionTitle>2. 操作权限矩阵粒度 (Permission Granularity)</SectionTitle>
            <div className='overflow-hidden rounded-lg border border-border-light'>
              <table className='w-full text-left font-body-sm'>
                <thead className='border-b border-border-light bg-surface-subtle-light font-label-sm text-[11px] text-foreground-muted-light'>
                  <tr>
                    <th className='px-3 py-2 font-medium'>权限能力</th>
                    <th className='px-2 py-2 text-center font-medium'>白名单角色</th>
                    <th className='px-2 py-2 text-center font-medium'>空间其他成员</th>
                    <th className='px-3 py-2 font-medium'>安全说明</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-border-light/60'>
                  {MATRIX_ROWS.map((row) => (
                    <tr key={row.key}>
                      <td
                        className={cn(
                          'px-3 py-2 font-medium',
                          row.danger ? 'text-status-destructive' : 'text-on-surface'
                        )}
                      >
                        <span className='inline-flex items-center gap-1.5'>
                          <MaterialIcon name={row.icon} size={16} />
                          {row.label}
                        </span>
                      </td>
                      <td className='px-2 py-2 text-center'>
                        <Checkbox
                          checked={active.grants[row.key].role}
                          disabled={row.roleLocked}
                          onCheckedChange={(value) =>
                            patch({
                              ...active,
                              grants: {
                                ...active.grants,
                                [row.key]: {
                                  ...active.grants[row.key],
                                  role: value === true,
                                },
                              },
                            })
                          }
                          aria-label={`${row.label} 白名单`}
                        />
                      </td>
                      <td className='px-2 py-2 text-center'>
                        <Checkbox
                          checked={active.grants[row.key].member}
                          disabled={row.memberLocked}
                          onCheckedChange={(value) =>
                            patch({
                              ...active,
                              grants: {
                                ...active.grants,
                                [row.key]: {
                                  ...active.grants[row.key],
                                  member: value === true,
                                },
                              },
                            })
                          }
                          aria-label={`${row.label} 其他成员`}
                        />
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2 text-[11px]',
                          row.danger
                            ? 'text-status-destructive'
                            : 'text-foreground-muted-light'
                        )}
                      >
                        {row.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className='space-y-2'>
            <span className='flex items-center gap-1.5 font-label-md font-semibold'>
              <span className='size-1.5 rounded-full bg-status-destructive' />
              3. 安全水印与防泄密保护 (DLP Controls)
            </span>
            <div className='space-y-2 rounded-lg border border-status-destructive/20 bg-status-destructive-bg-light/30 p-space-sm'>
              <DlpCheck
                checked={active.watermark}
                title='全屏动态光标员工工号 + 当前访问时间数字水印'
                hint='以微弱倾斜角度投射阅读者账户名、所属部门及动态时间戳，溯源截图泄露源。'
                onChange={(watermark) => patch({ ...active, watermark })}
              />
              <DlpCheck
                checked={active.blockCopy}
                title='禁止网页复制粘贴 (Copy Protection)'
                hint='屏蔽选中文本右键上下文菜单、快捷键 Ctrl+C / Cmd+C 及控制台剪贴板提取。'
                onChange={(blockCopy) => patch({ ...active, blockCopy })}
              />
              <DlpCheck
                checked={active.blockPrint}
                title='禁止在线打印与另存为 PDF'
                hint='拦截系统打印命令 (Ctrl+P)，渲染视图添加 CSS Print 阻断样式遮罩。'
                onChange={(blockPrint) => patch({ ...active, blockPrint })}
              />
            </div>
          </div>

          <div className='space-y-2'>
            <div className='flex items-center justify-between'>
              <SectionTitle>4. 审批与临时通行证 (Temporary Access Pass)</SectionTitle>
              <span className='font-code-sm text-[11px] font-medium text-status-success'>
                Auto-Workflow
              </span>
            </div>
            <div className='flex flex-col justify-between gap-space-sm rounded-lg border border-border-light/70 bg-surface-subtle-light/50 p-space-sm sm:flex-row sm:items-center'>
              <div>
                <div className='font-body-sm font-medium text-on-surface'>
                  允许非白名单用户在线申请临时阅读权限
                </div>
                <div className='font-label-sm text-[11px] text-foreground-muted-light'>
                  审批通过后自动授予 1 - 24 小时限时只读通行证，到期自动熔断回收。演示开关不创建工单。
                </div>
              </div>
              <div className='flex shrink-0 items-center gap-2'>
                <Select
                  value={active.tempHours}
                  onValueChange={(value) =>
                    patch({
                      ...active,
                      tempHours: value as AccessPolicy['tempHours'],
                    })
                  }
                >
                  <SelectTrigger
                    size='sm'
                    className='h-8 rounded border border-border-light bg-surface-container-lowest px-2 font-body-sm text-[12px] shadow-none'
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position='popper'>
                    <SelectGroup>
                      <SelectItem value='4'>默认有效 4 小时</SelectItem>
                      <SelectItem value='8'>默认有效 8 小时</SelectItem>
                      <SelectItem value='24'>默认有效 24 小时</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <Switch
                  tone='secondary'
                  checked={active.tempPass}
                  onCheckedChange={(tempPass) => patch({ ...active, tempPass })}
                />
              </div>
            </div>
          </div>
          {logNote ? (
            <p className='font-label-sm text-foreground-muted-light'>{logNote}</p>
          ) : null}
        </div>
      ) : null}
    </Dialog>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <span className='inline-flex items-center gap-1.5 font-label-md font-semibold tracking-wider text-on-surface uppercase'>
      <span className='inline-block h-3.5 w-1.5 rounded-full bg-secondary' />
      {children}
    </span>
  )
}

function ToggleRow({
  icon,
  iconClass,
  title,
  hint,
  checked,
  onChange,
}: {
  icon: string
  iconClass?: string
  title: string
  hint: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className='flex items-center justify-between gap-3 rounded-xl bg-surface-subtle-light p-3'>
      <div className='flex items-start gap-3'>
        <MaterialIcon
          name={icon}
          size={20}
          className={iconClass ?? 'mt-0.5 text-secondary'}
        />
        <div>
          <div className='font-body-md-medium text-on-surface'>{title}</div>
          <p className='mt-0.5 font-body-sm text-foreground-muted-light'>{hint}</p>
        </div>
      </div>
      <Switch tone='secondary' checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

function DlpCheck({
  checked,
  title,
  hint,
  onChange,
}: {
  checked: boolean
  title: string
  hint: string
  onChange: (value: boolean) => void
}) {
  return (
    <label className='flex cursor-pointer items-start gap-2.5 border-t border-status-destructive/10 pt-1 first:border-0 first:pt-0'>
      <Checkbox
        className='mt-0.5'
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
      />
      <span>
        <span className='font-body-sm font-medium text-on-surface'>{title}</span>
        <span className='mt-0.5 block font-label-sm text-[11px] text-foreground-muted-light'>
          {hint}
        </span>
      </span>
    </label>
  )
}
