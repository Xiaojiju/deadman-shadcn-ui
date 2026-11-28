import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { StatCard } from '@/components/business/stat-card'
import { SurfaceCard } from '@/components/business/surface-card'
import {
  KNOWLEDGE_DOCS,
  SPACE_GROUPS,
  type KnowledgeDoc,
  type KnowledgeSpace,
} from '@/features/knowledge/demo-data'

const LEVELS = [
  { id: 'L2', icon: 'public', label: '全员公开 (L2)' },
  { id: 'L3', icon: 'corporate_fare', label: '部门受控 (L3)' },
  { id: 'L4', icon: 'lock', label: '白名单密级 (L4)' },
] as const

export function KnowledgePage() {
  const { t } = useTranslation()
  const [groups, setGroups] = useState(SPACE_GROUPS)
  const [docs, setDocs] = useState(KNOWLEDGE_DOCS)
  const [spaceId, setSpaceId] = useState('arch')
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'list' | 'tree'>('list')
  const [query, setQuery] = useState('')
  const allSpaces = groups.flatMap((group) => group.spaces)
  const space = allSpaces.find((item) => item.id === spaceId) ?? allSpaces[0]
  const spaceDocs = space
    ? docs.filter((doc) => doc.spaceId === space.id)
    : []
  const visibleDocs = spaceDocs.filter((doc) => {
    const keyword = query.trim()
    if (!keyword) return true
    return `${doc.title} ${doc.summary} ${doc.owner} ${doc.level}`.includes(
      keyword
    )
  })

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title='企业知识库 Enterprise KB'
        badge={
          <>
            <Badge>{t('knowledge.badge')}</Badge>
            <DemoMark />
          </>
        }
        description='汇聚企业核心业务知识资产、产研文档与合规制度库，支持多空间隔离与按需授权。下列内容为画布演示数据。'
        actions={
          <>
            <Button variant='outline' onClick={() => setOpen(true)}>
              <MaterialIcon name='create_new_folder' size={16} />
              {t('knowledge.newSpace')}
            </Button>
            <Button
              onClick={() => {
                const doc: KnowledgeDoc = {
                  id: `local-${docs.length + 1}`,
                  spaceId: space.id,
                  title: '未命名制度草稿（本地演示）',
                  summary: '在本地列表中新增的演示文档，未写入服务器。',
                  level: '部门受控 (L3)',
                  heat: 0,
                  owner: '当前用户',
                  status: '已发布',
                }
                setDocs((current) => [doc, ...current])
              }}
            >
              <MaterialIcon name='add' size={16} />
              {t('knowledge.newDoc')}
            </Button>
          </>
        }
      />

      <div className='grid gap-space-md sm:grid-cols-2 xl:grid-cols-4'>
        <StatCard
          title='知识空间数'
          glyph='folder_copy'
          value='18'
          unit='个空间'
          meta='本月新增 2 个'
        />
        <StatCard
          title='沉淀文档数'
          glyph='history_edu'
          value='5,420'
          unit='篇'
          meta='近7天沉淀 +128'
        />
        <StatCard
          title='今日阅读与检索'
          glyph='description'
          value='28,910'
          unit='次'
          meta='活跃峰值 14:00-16:00'
        />
        <StatCard
          title='权限分级覆盖率'
          glyph='verified_user'
          value='100%'
          meta='动态水印与日志全受控'
        />
      </div>

      <div className='grid grid-cols-1 items-start gap-space-md lg:grid-cols-12'>
        <SurfaceCard className='p-space-md lg:col-span-4'>
          <div className='mb-3 flex items-center justify-between'>
            <h2 className='font-headline-sm'>{t('knowledge.catalog')}</h2>
            <MaterialIcon
              name='tune'
              size={18}
              className='text-foreground-muted-light'
            />
          </div>
          <div className='space-y-space-sm'>
            {groups.map((group) => (
              <div key={group.id}>
                <div className='mb-1 flex items-center gap-1 font-label-sm text-foreground-muted-light'>
                  <MaterialIcon name={group.icon} size={16} />
                  {group.title}
                  <span className='ml-auto'>{group.count}</span>
                </div>
                <div className='space-y-0.5'>
                  {group.spaces.map((item) => (
                    <button
                      key={item.id}
                      type='button'
                      onClick={() => setSpaceId(item.id)}
                      className={cn(
                        'w-full rounded-lg px-2 py-1.5 text-left font-body-sm',
                        item.id === space.id
                          ? 'bg-secondary-fixed text-on-secondary-fixed ring-1 ring-secondary'
                          : 'text-on-surface-variant hover:bg-surface-container-low'
                      )}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className='mt-4 rounded-lg bg-surface-subtle-light p-3 font-label-sm text-foreground-muted-light'>
            知识存储用量 68.4 GB / 200 GB
            <div className='mt-1 h-1.5 overflow-hidden rounded-full bg-surface-container'>
              <div className='h-full w-[34%] bg-secondary' />
            </div>
          </div>
        </SurfaceCard>

        <div className='space-y-space-md lg:col-span-8'>
          <SurfaceCard className='p-space-md'>
            <div className='flex flex-wrap items-start justify-between gap-3'>
              <div>
                <div className='flex flex-wrap items-center gap-2'>
                  <h2 className='font-headline-sm'>{space.name}</h2>
                  <Badge>{space.level} 部门级受限</Badge>
                  <span className='font-label-sm text-foreground-muted-light'>
                    {space.hint}
                  </span>
                </div>
                <p className='mt-2 max-w-3xl font-body-sm text-on-surface-variant'>
                  {space.desc ?? space.hint}
                </p>
                <div className='mt-2 flex flex-wrap gap-4 font-label-sm text-foreground-muted-light'>
                  {space.members ? (
                    <span className='inline-flex items-center gap-1'>
                      <MaterialIcon name='group' size={14} />
                      协同成员：{space.members}
                    </span>
                  ) : null}
                  {space.owner ? (
                    <span className='inline-flex items-center gap-1'>
                      <MaterialIcon name='manage_accounts' size={14} />
                      空间主理人：{space.owner}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className='flex gap-2'>
                <Button variant='outline' size='sm'>
                  <MaterialIcon name='share' size={16} />
                  空间分享
                </Button>
                <Button variant='outline' size='sm'>
                  <MaterialIcon name='admin_panel_settings' size={16} />
                  空间权限配置
                </Button>
              </div>
            </div>
          </SurfaceCard>

          <SurfaceCard className='p-space-md'>
            <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
              <h3 className='font-headline-sm'>
                {t('knowledge.docList')} · 共 {spaceDocs.length} 篇
              </h3>
              <div className='flex flex-wrap items-center gap-2'>
                <label className='relative'>
                  <MaterialIcon
                    name='search'
                    size={16}
                    className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
                  />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder='搜索标题、摘要或维护者'
                    className='h-8 w-56 rounded-lg border border-border-light bg-surface-container-lowest pr-3 pl-8 font-body-sm'
                  />
                </label>
                <Chip active={view === 'list'} onClick={() => setView('list')}>
                  <MaterialIcon name='list' size={14} /> 列表
                </Chip>
                <Chip active={view === 'tree'} onClick={() => setView('tree')}>
                  <MaterialIcon name='account_tree' size={14} /> 目录树
                </Chip>
              </div>
            </div>
            {visibleDocs.length === 0 ? (
              <EmptyPanel
                dense
                icon='menu_book'
                title='当前空间没有匹配的文档'
                description='换一个知识空间，或清空搜索。列表来自本地演示数据，未连接文档服务。'
              />
            ) : view === 'tree' ? (
              <ul className='border-l-2 border-secondary/30 pl-3'>
                {visibleDocs.map((doc) => (
                  <li key={doc.id} className='py-2'>
                    <div className='font-body-md-medium'>{doc.title}</div>
                    <div className='font-body-sm text-foreground-muted-light'>
                      {doc.summary}
                    </div>
                    <div className='mt-1 flex flex-wrap items-center gap-2'>
                      <Badge
                        tone={doc.status === '受保护' ? 'warning' : 'success'}
                      >
                        {doc.status}
                      </Badge>
                      <span className='font-label-sm text-foreground-muted-light'>
                        {doc.level} · {doc.owner}
                      </span>
                      <DocLinks />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className='overflow-x-auto'>
                <table className='w-full min-w-[720px] text-left'>
                  <thead>
                    <tr className='border-b border-border-light font-label-sm text-foreground-muted-light'>
                      <th className='py-2 font-medium'>文档标题与规约描述</th>
                      <th className='py-2 font-medium'>安全授权层级</th>
                      <th className='py-2 font-medium'>热度/阅读</th>
                      <th className='py-2 font-medium'>维护者</th>
                      <th className='py-2 font-medium'>状态</th>
                      <th className='py-2 font-medium'>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleDocs.map((doc) => (
                      <tr
                        key={doc.id}
                        className='border-b border-border-light last:border-0'
                      >
                        <td className='py-3 pr-3'>
                          <div className='font-body-md-medium'>{doc.title}</div>
                          <div className='font-body-sm text-foreground-muted-light'>
                            {doc.summary}
                          </div>
                        </td>
                        <td className='py-3 pr-3 font-body-sm'>{doc.level}</td>
                        <td className='py-3 pr-3 font-body-sm'>
                          {doc.heat.toLocaleString()}
                        </td>
                        <td className='py-3 pr-3 font-body-sm'>{doc.owner}</td>
                        <td className='py-3 pr-3'>
                          <Badge
                            tone={
                              doc.status === '受保护' ? 'warning' : 'success'
                            }
                          >
                            {doc.status}
                          </Badge>
                        </td>
                        <td className='py-3'>
                          <DocLinks />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className='mt-3 font-label-sm text-foreground-muted-light'>
              {visibleDocs.length === 0
                ? '没有可显示的文档 · 演示列表，未连接文档服务'
                : `显示 1 至 ${visibleDocs.length} 篇 · 演示列表，未连接文档服务`}
            </p>
          </SurfaceCard>
        </div>
      </div>

      <NewSpaceDialog
        open={open}
        onClose={() => setOpen(false)}
        onCreate={(space) => {
          setGroups((current) =>
            current.map((group) =>
              group.id === 'rd'
                ? {
                    ...group,
                    count: group.count + 1,
                    spaces: [space, ...group.spaces],
                  }
                : group
            )
          )
          setSpaceId(space.id)
          setOpen(false)
        }}
      />
    </div>
  )
}

function NewSpaceDialog({
  open,
  onClose,
  onCreate,
}: {
  open: boolean
  onClose: () => void
  onCreate: (space: KnowledgeSpace) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [key, setKey] = useState('SPACE-')
  const [desc, setDesc] = useState('')
  const [level, setLevel] = useState<(typeof LEVELS)[number]['id']>('L3')
  const [icon, setIcon] = useState('auto_stories')

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title='新建知识空间  Create Space'
      description='创建独立的团队知识沉淀与制度库，支持多级可见性隔离与防泄密权限配置。保存仅发生在本地演示列表。'
      className='max-w-2xl'
      footer={
        <>
          <Button variant='outline' onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => {
              if (!name.trim()) return
              onCreate({
                id: `local-${Date.now()}`,
                name: name.trim(),
                category: '产研与技术空间',
                level,
                count: 0,
                hint: key || 'SPACE-',
                desc: desc.trim() || '本地演示新建的知识空间。',
                members: '1 人',
                owner: '当前用户',
              })
              setName('')
              setDesc('')
            }}
          >
            <MaterialIcon name='add_circle' size={16} />
            {t('knowledge.createNow')}
          </Button>
        </>
      }
    >
      <div className='space-y-4'>
        <label className='block'>
          <span className='mb-1 flex justify-between font-label-sm'>
            空间名称 *{' '}
            <span className='text-foreground-muted-light'>
              {name.length} / 50
            </span>
          </span>
          <Input
            maxLength={50}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className='block'>
          <span className='mb-1 block font-label-sm'>空间唯一标识 (Key) *</span>
          <Input value={key} onChange={(e) => setKey(e.target.value)} />
          <p className='mt-1 font-label-sm text-foreground-muted-light'>
            唯一空间标识，用于文档索引、链接分享与 API 引用，创建后建议谨慎修改
          </p>
        </label>
        <div>
          <span className='mb-1 block font-label-sm'>空间图标与主题标识</span>
          <div className='flex flex-wrap gap-1.5'>
            {[
              'memory',
              'folder_managed',
              'security',
              'auto_stories',
              'groups',
              'database',
            ].map((item) => (
              <button
                key={item}
                type='button'
                className={cn(
                  'rounded-lg border p-2',
                  icon === item
                    ? 'border-secondary bg-secondary-fixed text-on-secondary-fixed'
                    : 'border-border-light'
                )}
                onClick={() => setIcon(item)}
              >
                <MaterialIcon name={item} size={18} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className='mb-1 block font-label-sm'>默认可见性隔离等级 *</span>
          <div className='space-y-1.5'>
            {LEVELS.map((item) => (
              <button
                key={item.id}
                type='button'
                onClick={() => setLevel(item.id)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left font-body-sm',
                  level === item.id
                    ? 'border-secondary bg-secondary-fixed/50'
                    : 'border-border-light'
                )}
              >
                <MaterialIcon name={item.icon} size={16} />
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <label className='block'>
          <span className='mb-1 flex justify-between font-label-sm'>
            空间描述 <span>{desc.length} / 300</span>
          </span>
          <Textarea
            maxLength={300}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
        </label>
        <div className='rounded-lg bg-surface-subtle-light p-3 font-body-sm text-on-surface-variant'>
          <div className='mb-1 font-body-md-medium'>成员加入申请与审批流</div>
          允许成员自发申请加入空间。演示中默认「逐级依次审批」，超时 24
          小时转办至空间主负责人。不会创建真实审批流。
        </div>
      </div>
    </Dialog>
  )
}

function DocLinks() {
  const { t } = useTranslation()
  return (
    <div className='flex flex-wrap gap-2'>
      <Link
        to='/knowledge/preview'
        className='font-body-sm text-secondary hover:underline'
      >
        {t('knowledge.openPreview')}
      </Link>
      <Link
        to='/knowledge/editor'
        className='font-body-sm text-secondary hover:underline'
      >
        {t('knowledge.openEditor')}
      </Link>
    </div>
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
        'inline-flex items-center gap-1 rounded-lg px-2 py-1 font-label-sm',
        active
          ? 'bg-secondary-fixed text-on-secondary-fixed'
          : 'bg-surface-subtle-light text-on-surface-variant'
      )}
    >
      {children}
    </button>
  )
}
