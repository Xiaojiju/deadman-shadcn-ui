import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useInstalledComponents, useSystemAbout } from '@/api/components'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { ProductGap } from '@/components/business/product-gap'
import { StatCard } from '@/components/business/stat-card'
import { SurfaceCard } from '@/components/business/surface-card'

const CATEGORIES = [
  ['all', 'components.all'],
  ['process', 'components.metricProcess'],
  ['form', 'components.metricForm'],
  ['table', 'components.metricTable'],
  ['feedback', 'components.metricFeedback'],
] as const

type Category = Exclude<(typeof CATEGORIES)[number][0], 'all'>
type PreviewKind =
  | 'avatar'
  | 'layout'
  | 'table'
  | 'dialog'
  | 'tree'
  | 'theme'
  | 'guard'
  | 'badge'
  | 'empty'
  | 'generic'

interface CatalogCard {
  code: string
  name: string
  description: string
  category: Category
  preview: PreviewKind
  tags: string[]
  demo: boolean
}

const DEMO: {
  code: string
  name: string
  nameEn: string
  description: string
  descriptionEn: string
  category: Category
  preview: PreviewKind
  tags: string[]
  tagsEn: string[]
}[] = [
  {
    code: 'cmp.avatar',
    name: '公共头像上传',
    nameEn: 'Avatar uploader',
    description: '支持 JPG、PNG、WebP、GIF，上限 10MB，用于账户与成员头像。',
    descriptionEn:
      'JPG, PNG, WebP, and GIF up to 10MB for account and member photos.',
    category: 'form',
    preview: 'avatar',
    tags: ['用户管理', '个人设置'],
    tagsEn: ['Users', 'Account'],
  },
  {
    code: 'cmp.layout',
    name: '主从双栏配置器',
    nameEn: 'Master-detail layout',
    description: '左侧列表固定宽度，右侧承接详情，避免配置页被挤成一列。',
    descriptionEn:
      'A fixed list beside a detail pane so configuration stays readable.',
    category: 'process',
    preview: 'layout',
    tags: ['角色与权限', '数据字典'],
    tagsEn: ['Roles', 'Dictionaries'],
  },
  {
    code: 'cmp.table',
    name: '高保真数据表格',
    nameEn: 'Data table',
    description: '表头、状态徽标、行操作与空结果占位，用于名单与审计列表。',
    descriptionEn:
      'Header, status chips, row actions, and an in-grid empty state.',
    category: 'table',
    preview: 'table',
    tags: ['用户管理', '审计'],
    tagsEn: ['Users', 'Audit'],
  },
  {
    code: 'cmp.dialog',
    name: '单列标准表单弹窗',
    nameEn: 'Form dialog',
    description: '标题、字段与底部操作固定分区，用于新建与编辑。',
    descriptionEn:
      'Title, fields, and footer actions stay in separate regions.',
    category: 'feedback',
    preview: 'dialog',
    tags: ['新建用户', '编辑'],
    tagsEn: ['New user', 'Edit'],
  },
  {
    code: 'cmp.tree',
    name: '组织机构树选择器',
    nameEn: 'Org tree select',
    description: '部门层级可展开，选中项回写到表单，不跳转页面。',
    descriptionEn:
      'Expand a department tree and write the selection back to the form.',
    category: 'form',
    preview: 'tree',
    tags: ['部门管理', '用户'],
    tagsEn: ['Departments', 'Users'],
  },
  {
    code: 'cmp.theme',
    name: '外观与多主题抽屉',
    nameEn: 'Appearance drawer',
    description: '浅色、深色与品牌色在同一抽屉内即时预览。',
    descriptionEn: 'Preview light, dark, and brand color from one drawer.',
    category: 'feedback',
    preview: 'theme',
    tags: ['外观偏好'],
    tagsEn: ['Appearance'],
  },
  {
    code: 'cmp.guard',
    name: '受保护对象与权限锁',
    nameEn: 'Permission guard',
    description: '内置角色与受保护对象显示锁标，避免被误删。',
    descriptionEn:
      'Built-in and protected objects show a lock so they are not removed by mistake.',
    category: 'form',
    preview: 'guard',
    tags: ['角色与权限'],
    tagsEn: ['Roles'],
  },
  {
    code: 'cmp.badge',
    name: '状态指示器标签',
    nameEn: 'Status badge',
    description: '正常、停用、告警三种语气，用于列表与详情页眉。',
    descriptionEn:
      'Active, disabled, and warning tones for lists and page headers.',
    category: 'feedback',
    preview: 'badge',
    tags: ['用户', '部门'],
    tagsEn: ['Users', 'Departments'],
  },
  {
    code: 'cmp.empty',
    name: '全局空状态与加载骨架',
    nameEn: 'Empty state',
    description: '筛选无结果时把空态放进原有格子，不拆掉外层网格。',
    descriptionEn:
      'An empty filter stays inside the grid instead of replacing the page.',
    category: 'feedback',
    preview: 'empty',
    tags: ['列表', '目录'],
    tagsEn: ['Lists', 'Catalog'],
  },
]

function categorize(code: string, name: string): Category {
  const hay = `${code} ${name}`.toLowerCase()
  if (/(process|workflow|bpm|agent)/.test(hay)) return 'process'
  if (/(table|grid|list)/.test(hay)) return 'table'
  if (/(toast|dialog|drawer|sheet|notice)/.test(hay)) return 'feedback'
  return 'form'
}

export function ComponentsPage() {
  const { t, i18n } = useTranslation()
  const en = i18n.language.startsWith('en')
  const components = useInstalledComponents()
  const about = useSystemAbout()
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] =
    useState<(typeof CATEGORIES)[number][0]>('all')
  const catalog = useMemo<CatalogCard[]>(() => {
    const demo = DEMO.map((item) => ({
      code: item.code,
      name: en ? item.nameEn : item.name,
      description: en ? item.descriptionEn : item.description,
      category: item.category,
      preview: item.preview,
      tags: en ? item.tagsEn : item.tags,
      demo: true,
    }))
    const remote = (components.data ?? [])
      .filter((item) => !demo.some((card) => card.code === item.code))
      .map((item) => ({
        code: item.code,
        name: item.name,
        description: item.description,
        category: categorize(item.code, item.name),
        preview: 'generic' as const,
        tags: [] as string[],
        demo: false,
      }))
    return [...demo, ...remote]
  }, [components.data, en])
  const counts = useMemo(() => {
    const next = { process: 0, form: 0, table: 0, feedback: 0 }
    for (const item of catalog) next[item.category] += 1
    return next
  }, [catalog])
  const visible = catalog.filter((item) => {
    if (category !== 'all' && item.category !== category) return false
    const q = keyword.trim().toLowerCase()
    return (
      !q ||
      `${item.name} ${item.code} ${item.description} ${item.tags.join(' ')}`
        .toLowerCase()
        .includes(q)
    )
  })

  return (
    <div className='space-y-space-md'>
      <PageHeader
        title={t('components.title')}
        badge={<Badge>{t('components.badge')}</Badge>}
        description={t('components.subtitle')}
        status={
          <span className='inline-flex flex-wrap items-center gap-2'>
            <DemoMark />
            <span className='font-label-sm text-muted-foreground'>
              {about.data?.version
                ? `${about.data.name} ${about.data.version}`
                : t('components.runtime')}
            </span>
          </span>
        }
      />
      <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-5'>
        <StatCard
          glyph='widgets'
          title={t('components.metricTotal')}
          value={catalog.length}
        />
        <StatCard
          glyph='account_tree'
          title={t('components.metricProcess')}
          value={counts.process}
        />
        <StatCard
          glyph='edit_note'
          title={t('components.metricForm')}
          value={counts.form}
        />
        <StatCard
          glyph='table'
          title={t('components.metricTable')}
          value={counts.table}
        />
        <StatCard
          glyph='chat_bubble'
          title={t('components.metricFeedback')}
          value={counts.feedback}
        />
      </div>
      <SurfaceCard className='flex flex-wrap items-center gap-2 p-3'>
        <div className='relative min-w-[220px] flex-1'>
          <MaterialIcon
            name='search'
            size={16}
            className='absolute top-2.5 left-3 text-muted-foreground'
          />
          <Input
            className='bg-surface-container-low pl-9'
            value={keyword}
            placeholder={t('components.search')}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </div>
        {CATEGORIES.map(([key, label]) => {
          const count = key === 'all' ? catalog.length : counts[key]
          return (
            <Button
              key={key}
              size='sm'
              variant={category === key ? 'default' : 'outline'}
              className='rounded-full'
              onClick={() => setCategory(key)}
            >
              {t(label)} ({count})
            </Button>
          )
        })}
      </SurfaceCard>
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
        {visible.length === 0 ? (
          <SurfaceCard className='col-span-full'>
            <EmptyPanel
              icon='widgets'
              title={t('common.noResult')}
              description={t('components.search')}
            />
          </SurfaceCard>
        ) : (
          visible.map((item) => (
            <SurfaceCard key={item.code} className='flex flex-col p-5'>
              <div className='mb-2 flex items-start justify-between gap-2'>
                <Badge>
                  {t(
                    CATEGORIES.find(([key]) => key === item.category)?.[1] ??
                      'components.all'
                  )}
                </Badge>
                {item.demo ? (
                  <DemoMark />
                ) : (
                  <Badge tone='success'>{t('components.installed')}</Badge>
                )}
              </div>
              <h2 className='font-headline-sm'>{item.name}</h2>
              <p className='font-code-sm text-muted-foreground'>{item.code}</p>
              <p className='mt-2 font-body-sm text-muted-foreground'>
                {item.description}
              </p>
              <div className='mt-4 rounded-xl border border-dashed border-border bg-surface-container-low p-3'>
                <Preview kind={item.preview} />
              </div>
              {item.tags.length > 0 ? (
                <p className='mt-3 font-label-sm text-muted-foreground'>
                  {item.tags.join(' · ')}
                </p>
              ) : null}
            </SurfaceCard>
          ))
        )}
      </div>
      <ProductGap>{t('common.previewOnly')}</ProductGap>
    </div>
  )
}

function Preview({ kind }: { kind: PreviewKind }) {
  if (kind === 'avatar') {
    return (
      <div className='flex items-center gap-3'>
        <span className='flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-on-primary'>
          <MaterialIcon name='person' size={22} />
        </span>
        <div className='flex-1 space-y-1.5'>
          <div className='h-2 w-24 rounded bg-border' />
          <div className='h-7 rounded-md bg-surface-container-lowest shadow-xs' />
        </div>
      </div>
    )
  }
  if (kind === 'layout') {
    return (
      <div className='grid h-16 grid-cols-[72px_minmax(0,1fr)] gap-2'>
        <div className='rounded-md bg-secondary-fixed' />
        <div className='rounded-md bg-surface-container-lowest shadow-xs' />
      </div>
    )
  }
  if (kind === 'table') {
    return (
      <div className='overflow-hidden rounded-md border border-border bg-surface-container-lowest text-[11px]'>
        <div className='grid grid-cols-3 bg-surface-container-low px-2 py-1 text-muted-foreground'>
          <span>Name</span>
          <span>Status</span>
          <span>Action</span>
        </div>
        <div className='grid grid-cols-3 px-2 py-1.5'>
          <span>admin</span>
          <span className='text-emerald-700'>OK</span>
          <span>Edit</span>
        </div>
      </div>
    )
  }
  if (kind === 'dialog') {
    return (
      <div className='mx-auto w-40 rounded-lg bg-surface-container-lowest p-2 shadow-sm'>
        <div className='mb-2 h-2 w-16 rounded bg-border' />
        <div className='mb-2 h-6 rounded bg-surface-container-low' />
        <div className='flex justify-end gap-1'>
          <span className='h-5 w-8 rounded bg-surface-container-low' />
          <span className='h-5 w-10 rounded bg-primary' />
        </div>
      </div>
    )
  }
  if (kind === 'tree') {
    return (
      <div className='space-y-1 font-label-sm'>
        <div className='rounded bg-secondary-fixed px-2 py-1'>集团</div>
        <div className='ml-3 rounded px-2 py-1'>基础架构部</div>
        <div className='ml-6 rounded px-2 py-1 text-muted-foreground'>
          容器平台组
        </div>
      </div>
    )
  }
  if (kind === 'theme') {
    return (
      <div className='flex items-center gap-2'>
        {['#0051d5', '#4f46e5', '#059669', '#d97706', '#e11d48'].map(
          (color) => (
            <span
              key={color}
              className='h-6 w-6 rounded-full border border-white shadow-xs'
              style={{ backgroundColor: color }}
            />
          )
        )}
      </div>
    )
  }
  if (kind === 'guard') {
    return (
      <div className='flex items-center justify-between rounded-md bg-surface-container-lowest px-3 py-2'>
        <span className='font-label-sm'>SUPER_ADMIN</span>
        <MaterialIcon name='lock' size={16} />
      </div>
    )
  }
  if (kind === 'badge') {
    return (
      <div className='flex flex-wrap gap-2'>
        <Badge tone='success'>Active</Badge>
        <Badge>Idle</Badge>
        <Badge tone='warning'>Review</Badge>
      </div>
    )
  }
  if (kind === 'empty') {
    return (
      <div className='flex flex-col items-center py-2 text-muted-foreground'>
        <MaterialIcon name='inbox' size={20} />
        <span className='mt-1 font-label-sm'>Empty</span>
      </div>
    )
  }
  return (
    <div className={cn('space-y-1.5')}>
      <div className='h-2 w-1/2 rounded bg-border' />
      <div className='h-8 rounded bg-surface-container-lowest shadow-xs' />
    </div>
  )
}
