import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import * as XLSX from 'xlsx'
import { uploadFile } from '@/api/http'
import {
  inboxApi,
  type NotificationCategory,
  type NotificationPriority,
  type SendAudience,
  type SendDraft,
} from '@/api/notifications'
import { departmentsApi, positionsApi, usersApi } from '@/api/system'
import { SEED_DEPARTMENTS, SEED_POSITIONS, SEED_USERS } from '@/lib/demo-seed'
import { withSeed } from '@/lib/seeded-list'
import { cn } from '@/lib/utils'
import type { Department, Position, User } from '@/types/system'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { Dialog } from '@/components/ui/dialog'
import { Sheet } from '@/components/ui/sheet'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MarkdownBody } from '@/components/business/markdown-body'
import { MaterialIcon } from '@/components/business/material-icon'
import { SurfaceCard } from '@/components/business/surface-card'
import {
  UserIdentity,
  toUserIdentity,
} from '@/components/business/user-identity'

type ContentKind = 'text' | 'kv' | 'table' | 'media' | 'alert'
type PaletteKind = 'large' | 'small' | ContentKind
type AlertTone = 'warning' | 'danger' | 'info'
type CanvasStyle = 'rich' | 'plain' | 'split'
type Selection =
  | { type: 'large'; id: string }
  | { type: 'small'; largeId: string; id: string }
  | { type: 'content'; largeId: string; smallId?: string; id: string }

interface KvItem {
  label: string
  value: string
}

interface MediaFile {
  id: string
  name: string
  url: string
  kind: 'image' | 'file'
  sizeLabel: string
  fileId?: string
}

interface ContentElement {
  id: string
  kind: ContentKind
  title: string
  body: string
  kvItems: KvItem[]
  columns: string[]
  rows: string[][]
  files: MediaFile[]
  alertTone: AlertTone
}

interface SmallModule {
  id: string
  kind: 'small'
  title: string
  children: ContentElement[]
}

interface LargeModule {
  id: string
  kind: 'large'
  title: string
  children: Array<SmallModule | ContentElement>
}

interface ComposerDraft {
  title: string
  category: NotificationCategory
  priority: NotificationPriority
  audience: SendAudience
  userIds: string[]
  departmentIds: string[]
  positionIds: string[]
  modules: LargeModule[]
  selected: Selection | null
  canvasStyle: CanvasStyle
  templateName: string
}

const DRAFT_KEY = 'NOTICE_COMPOSER_DRAFT_V3'
const LIMIT = 12
const TITLE_MAX = 200
const CONTENT_KINDS = new Set<ContentKind>([
  'text',
  'kv',
  'table',
  'media',
  'alert',
])

const STRUCTURE_PALETTE: {
  kind: 'large' | 'small'
  key: string
  hint: string
  mark: string
}[] = [
  {
    kind: 'large',
    key: 'messages.blockSection',
    hint: 'messages.blockSectionHint',
    mark: 'messages.markSection',
  },
  {
    kind: 'small',
    key: 'messages.blockCard',
    hint: 'messages.blockCardHint',
    mark: 'messages.markCard',
  },
]

const CONTENT_PALETTE: {
  kind: ContentKind
  key: string
  hint: string
  mark: string
}[] = [
  {
    kind: 'text',
    key: 'messages.blockText',
    hint: 'messages.blockTextHint',
    mark: 'messages.markText',
  },
  {
    kind: 'kv',
    key: 'messages.blockKv',
    hint: 'messages.blockKvHint',
    mark: 'messages.markKv',
  },
  {
    kind: 'table',
    key: 'messages.blockTable',
    hint: 'messages.blockTableHint',
    mark: 'messages.markTable',
  },
  {
    kind: 'media',
    key: 'messages.blockImage',
    hint: 'messages.blockImageHint',
    mark: 'messages.markImage',
  },
  {
    kind: 'alert',
    key: 'messages.blockAlert',
    hint: 'messages.blockAlertHint',
    mark: 'messages.markAlert',
  },
]

const MARK_TONE: Record<PaletteKind, string> = {
  large: 'bg-secondary-fixed text-on-secondary-fixed',
  small: 'bg-primary-fixed text-on-primary-fixed',
  text: 'bg-surface-container-high text-on-surface-variant',
  kv: 'bg-surface-container-high text-on-surface-variant',
  table: 'bg-surface-container-high text-on-surface-variant',
  media: 'bg-secondary text-on-secondary',
  alert: 'bg-status-warning-bg-light text-status-warning',
}

const STYLES: { id: CanvasStyle; key: string }[] = [
  { id: 'rich', key: 'messages.styleRich' },
  { id: 'plain', key: 'messages.stylePlain' },
  { id: 'split', key: 'messages.styleSplit' },
]

const AUDIENCE: {
  value: SendAudience
  label: string
  meta: string
  icon: string
}[] = [
  {
    value: 'all',
    label: 'messages.everyone',
    meta: 'messages.everyoneMeta',
    icon: 'public',
  },
  {
    value: 'departments',
    label: 'messages.departments',
    meta: 'messages.deptMeta',
    icon: 'account_tree',
  },
  {
    value: 'positions',
    label: 'messages.positions',
    meta: 'messages.positionMeta',
    icon: 'badge',
  },
  {
    value: 'users',
    label: 'messages.users',
    meta: 'messages.userMeta',
    icon: 'person_search',
  },
]

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

function clock(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function emptyContent(kind: ContentKind): ContentElement {
  return {
    id: uid(kind),
    kind,
    title:
      kind === 'text'
        ? '正文概述说明'
        : kind === 'media'
          ? '关联维护示意图'
          : kind === 'alert'
            ? '数据库连接瞬时重连预警'
            : kind === 'kv'
              ? '关键参数'
              : '影响面清单',
    body:
      kind === 'text'
        ? '为进一步提升生产集群高并发吞吐量与灾备冗余度，请各业务线提前做好长连接重试策略配置。'
        : kind === 'alert'
          ? '主从切换期间可能出现短暂超时，请勿触发大规模数据回滚。'
          : '',
    kvItems:
      kind === 'kv'
        ? [
            { label: '窗口开始', value: '2026-10-24 02:00' },
            { label: '窗口结束', value: '2026-10-24 04:00' },
          ]
        : [],
    columns:
      kind === 'table'
        ? ['受影响系统组件', '服务状态', '预计抖动时长', '双活接管机制']
        : [],
    rows:
      kind === 'table'
        ? [
            ['用户中心 Auth 服务', '短暂只读', '< 30 秒', '自动无感切换'],
            ['财务结算与订单入账', '暂停写入', '120 秒', 'MQ 消息延迟消费'],
          ]
        : [],
    files: [],
    alertTone: 'warning',
  }
}

function emptySmall(title = '小模块卡片'): SmallModule {
  return { id: uid('small'), kind: 'small', title, children: [] }
}

function emptyLarge(title = '大模块容器'): LargeModule {
  return { id: uid('large'), kind: 'large', title, children: [] }
}

function loadDraft(): Partial<ComposerDraft> | null {
  try {
    const raw = JSON.parse(
      sessionStorage.getItem(DRAFT_KEY) ?? 'null'
    ) as Partial<ComposerDraft> | null
    if (!raw || typeof raw !== 'object') return null
    return raw
  } catch {
    return null
  }
}

function isContent(node: SmallModule | ContentElement): node is ContentElement {
  return CONTENT_KINDS.has((node as ContentElement).kind)
}

function isSmall(node: SmallModule | ContentElement): node is SmallModule {
  return (node as SmallModule).kind === 'small'
}

function countMounted(modules: LargeModule[]) {
  let total = 0
  for (const large of modules) {
    for (const child of large.children) {
      if (isSmall(child)) total += child.children.length
      else total += 1
    }
  }
  return total
}

function serializeContent(el: ContentElement): string {
  if (el.kind === 'text') return `### ${el.title}\n${el.body}`.trim()
  if (el.kind === 'alert') return `> [${el.alertTone}] ${el.title}\n> ${el.body}`
  if (el.kind === 'kv') {
    return [
      `### ${el.title}`,
      ...el.kvItems.map((item) => `- ${item.label}: ${item.value}`),
    ].join('\n')
  }
  if (el.kind === 'table') {
    const head = `| ${el.columns.join(' | ')} |`
    const sep = `| ${el.columns.map(() => '---').join(' | ')} |`
    const body = el.rows.map((row) => `| ${row.join(' | ')} |`).join('\n')
    return [head, sep, body].filter(Boolean).join('\n')
  }
  const lines = [`### ${el.title}`]
  if (!el.files.length) {
    lines.push('_暂无图片或附件_')
    return lines.join('\n')
  }
  for (const file of el.files) {
    const label = file.name.replace(/[[\]]/g, '')
    if (file.kind === 'image' && file.url) {
      lines.push(`![${label}](${file.url})`)
    } else if (file.url) {
      lines.push(`[${label}](${file.url})`)
    } else {
      lines.push(`- ${label}`)
    }
  }
  return lines.join('\n\n')
}

function serializeModules(modules: LargeModule[]) {
  return modules
    .map((large) => {
      const parts = [`## ${large.title}`]
      for (const child of large.children) {
        if (isSmall(child)) {
          parts.push(`### ${child.title}`)
          for (const el of child.children) parts.push(serializeContent(el))
        } else {
          parts.push(serializeContent(child))
        }
      }
      return parts.join('\n\n')
    })
    .join('\n\n')
}

function findSelection(
  modules: LargeModule[],
  selected: Selection | null
): {
  large?: LargeModule
  small?: SmallModule
  content?: ContentElement
} {
  if (!selected) return {}
  const large = modules.find((item) =>
    selected.type === 'large'
      ? item.id === selected.id
      : item.id === selected.largeId
  )
  if (!large) return {}
  if (selected.type === 'large') return { large }
  if (selected.type === 'small') {
    const small = large.children.find(
      (child): child is SmallModule =>
        isSmall(child) && child.id === selected.id
    )
    return { large, small }
  }
  if (selected.smallId) {
    const small = large.children.find(
      (child): child is SmallModule =>
        isSmall(child) && child.id === selected.smallId
    )
    const content = small?.children.find((item) => item.id === selected.id)
    return { large, small, content }
  }
  const content = large.children.find(
    (child): child is ContentElement =>
      isContent(child) && child.id === selected.id
  )
  return { large, content }
}

type ComposerStructured = {
  version: 1
  modules: LargeModule[]
  canvasStyle: CanvasStyle
  templateName: string
  selected: Selection | null
}

function audienceFromTargetType(targetType?: number): SendAudience {
  if (targetType === 1) return 'users'
  if (targetType === 2) return 'departments'
  if (targetType === 3) return 'positions'
  return 'all'
}

function parseIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item) => String(item)).filter(Boolean)
}

function parseTargetPayload(json?: string | null): {
  userIds: string[]
  departmentIds: string[]
  positionIds: string[]
} {
  if (!json) return { userIds: [], departmentIds: [], positionIds: [] }
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>
    return {
      userIds: parseIdList(parsed.userIds),
      departmentIds: parseIdList(parsed.departmentIds),
      positionIds: parseIdList(parsed.positionIds),
    }
  } catch {
    return { userIds: [], departmentIds: [], positionIds: [] }
  }
}

function parseStructured(raw?: string | null): ComposerStructured | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<ComposerStructured>
    if (!Array.isArray(parsed.modules)) return null
    return {
      version: 1,
      modules: parsed.modules as LargeModule[],
      canvasStyle:
        parsed.canvasStyle === 'plain' || parsed.canvasStyle === 'split'
          ? parsed.canvasStyle
          : 'rich',
      templateName:
        typeof parsed.templateName === 'string' ? parsed.templateName : '',
      selected: (parsed.selected as Selection | null) ?? null,
    }
  } catch {
    return null
  }
}

export function ComposePage({ draftId: initialDraftId }: { draftId?: string }) {
  const { t } = useTranslation()
  const restored = useState(loadDraft)[0]
  const users = useQuery({
    queryKey: ['users'],
    queryFn: usersApi.list,
    retry: false,
  })
  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: departmentsApi.list,
    retry: false,
  })
  const positions = useQuery({
    queryKey: ['positions'],
    queryFn: positionsApi.list,
    retry: false,
  })
  const usersSeeded = withSeed(users.data, SEED_USERS, {
    error: users.error,
    pending: users.isPending,
  })
  const departmentsSeeded = withSeed(departments.data, SEED_DEPARTMENTS, {
    error: departments.error,
    pending: departments.isPending,
  })
  const positionsSeeded = withSeed(positions.data, SEED_POSITIONS, {
    error: positions.error,
    pending: positions.isPending,
  })

  const [title, setTitle] = useState(restored?.title ?? '')
  const [category, setCategory] = useState<NotificationCategory>(
    restored?.category === 'todo' ? 'todo' : 'notice'
  )
  const [priority, setPriority] = useState<NotificationPriority>(
    restored?.priority === 'urgent' ? 'urgent' : 'normal'
  )
  const [audience, setAudience] = useState<SendAudience>(
    restored?.audience === 'users' ||
      restored?.audience === 'departments' ||
      restored?.audience === 'positions'
      ? restored.audience
      : 'all'
  )
  const [userIds, setUserIds] = useState<string[]>(restored?.userIds ?? [])
  const [departmentIds, setDepartmentIds] = useState<string[]>(
    restored?.departmentIds ?? []
  )
  const [positionIds, setPositionIds] = useState<string[]>(
    restored?.positionIds ?? []
  )
  const [modules, setModules] = useState<LargeModule[]>(() => {
    if (Array.isArray(restored?.modules) && restored.modules.length) {
      return restored.modules as LargeModule[]
    }
    return []
  })
  const [selected, setSelected] = useState<Selection | null>(() => {
    if (restored?.selected) return restored.selected as Selection
    const initial =
      Array.isArray(restored?.modules) && restored.modules.length
        ? (restored.modules as LargeModule[])
        : []
    const first = initial[0]
    return first ? { type: 'large', id: first.id } : null
  })
  const [canvasStyle, setCanvasStyle] = useState<CanvasStyle>(
    restored?.canvasStyle === 'plain' || restored?.canvasStyle === 'split'
      ? restored.canvasStyle
      : 'rich'
  )
  const [templateName, setTemplateName] = useState(restored?.templateName ?? '')
  const [propTab, setPropTab] = useState<'module' | 'global'>('module')
  const [showPreview, setShowPreview] = useState(false)
  const [showConfirmSend, setShowConfirmSend] = useState(false)
  const [showTree, setShowTree] = useState(false)
  const [savedAt, setSavedAt] = useState(() => clock(new Date()))
  const [serverDraftId, setServerDraftId] = useState<string | undefined>(
    initialDraftId
  )
  const [draftHydrated, setDraftHydrated] = useState(!initialDraftId)
  const [channels, setChannels] = useState({
    mail: true,
    sms: false,
    im: true,
  })
  const [activeDrag, setActiveDrag] = useState<PaletteKind | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  )

  const selection = findSelection(modules, selected)
  const mounted = countMounted(modules)
  const content = useMemo(() => serializeModules(modules), [modules])

  useEffect(() => {
    const payload: ComposerDraft = {
      title,
      category,
      priority,
      audience,
      userIds,
      departmentIds,
      positionIds,
      modules,
      selected,
      canvasStyle,
      templateName,
    }
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(payload))
      setSavedAt(clock(new Date()))
    } catch {
      /* ignore */
    }
  }, [
    audience,
    canvasStyle,
    category,
    departmentIds,
    modules,
    positionIds,
    priority,
    selected,
    templateName,
    title,
    userIds,
  ])

  useEffect(() => {
    if (!initialDraftId) {
      setDraftHydrated(true)
      return
    }
    let cancelled = false
    setDraftHydrated(false)
    void inboxApi
      .getDraft(initialDraftId)
      .then((draft) => {
        if (cancelled) return
        const structured = parseStructured(draft.structuredContent)
        const targets = parseTargetPayload(draft.targetPayloadJson)
        setServerDraftId(draft.id)
        setTitle(draft.title ?? '')
        setCategory(draft.category === 'todo' ? 'todo' : 'notice')
        setPriority(draft.priority === 'urgent' ? 'urgent' : 'normal')
        setAudience(audienceFromTargetType(draft.targetType))
        setUserIds(targets.userIds)
        setDepartmentIds(targets.departmentIds)
        setPositionIds(targets.positionIds)
        if (structured) {
          setModules(structured.modules)
          setCanvasStyle(structured.canvasStyle)
          setTemplateName(structured.templateName)
          setSelected(structured.selected)
        }
        setDraftHydrated(true)
      })
      .catch((error) => {
        if (cancelled) return
        toast.error(
          error instanceof Error ? error.message : t('common.error')
        )
        setDraftHydrated(true)
      })
    return () => {
      cancelled = true
    }
  }, [initialDraftId, t])

  function buildStructuredContent() {
    const payload: ComposerStructured = {
      version: 1,
      modules,
      canvasStyle,
      templateName,
      selected,
    }
    return JSON.stringify(payload)
  }

  function buildSendDraft(): SendDraft {
    return {
      title: title.trim(),
      content: content || title.trim(),
      audience,
      userIds,
      departmentIds,
      positionIds,
      category,
      priority,
      structuredContent: buildStructuredContent(),
    }
  }

  const send = useMutation({
    mutationFn: (draft: SendDraft) =>
      serverDraftId
        ? inboxApi.sendDraft(serverDraftId, draft)
        : inboxApi.send(draft),
    onSuccess: () => {
      try {
        sessionStorage.removeItem(DRAFT_KEY)
      } catch {
        /* ignore */
      }
      setShowConfirmSend(false)
      toast.success(t('messages.send'))
      window.location.replace('#/messages/sent')
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : t('common.error')),
  })

  const saveServerDraft = useMutation({
    mutationFn: () =>
      inboxApi.saveDraft(
        {
          title: title.trim(),
          content,
          audience,
          userIds,
          departmentIds,
          positionIds,
          category,
          priority,
          structuredContent: buildStructuredContent(),
        },
        serverDraftId
      ),
    onSuccess: (draft) => {
      setServerDraftId(draft.id)
      toast.success(t('messages.draftSaveDone'))
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : t('common.error')),
  })

  function addLarge(atEnd = true) {
    if (modules.length >= LIMIT) return
    const item = emptyLarge(`模块 ${String(modules.length + 1).padStart(2, '0')}：新章节`)
    setModules((current) => (atEnd ? [...current, item] : [item, ...current]))
    setSelected({ type: 'large', id: item.id })
    setPropTab('module')
  }

  function addSmallTo(largeId: string) {
    const item = emptySmall()
    setModules((current) =>
      current.map((large) =>
        large.id === largeId
          ? { ...large, children: [...large.children, item] }
          : large
      )
    )
    setSelected({ type: 'small', largeId, id: item.id })
    setPropTab('module')
  }

  function addContentTo(
    largeId: string,
    kind: ContentKind,
    smallId?: string
  ) {
    const item = emptyContent(kind)
    setModules((current) =>
      current.map((large) => {
        if (large.id !== largeId) return large
        if (!smallId) {
          return { ...large, children: [...large.children, item] }
        }
        return {
          ...large,
          children: large.children.map((child) =>
            isSmall(child) && child.id === smallId
              ? { ...child, children: [...child.children, item] }
              : child
          ),
        }
      })
    )
    setSelected({ type: 'content', largeId, smallId, id: item.id })
    setPropTab('module')
  }

  function placePalette(kind: PaletteKind, target?: string) {
    if (kind === 'large') {
      addLarge(true)
      return
    }
    if (kind === 'small') {
      const largeId =
        target?.startsWith('large:')
          ? target.slice(6)
          : selection.large?.id ?? modules[modules.length - 1]?.id
      if (!largeId) {
        toast.message(t('messages.needLargeFirst'))
        return
      }
      addSmallTo(largeId)
      return
    }
    const largeId =
      target?.startsWith('large:')
        ? target.slice(6)
        : target?.startsWith('small:')
          ? selection.large?.id ??
            modules.find((large) =>
              large.children.some(
                (child) => isSmall(child) && child.id === target.slice(6)
              )
            )?.id
          : selection.large?.id ?? modules[modules.length - 1]?.id
    if (!largeId) {
      toast.message(t('messages.needLargeFirst'))
      return
    }
    const smallId =
      target?.startsWith('small:')
        ? target.slice(6)
        : selected?.type === 'small'
          ? selected.id
          : selected?.type === 'content'
            ? selected.smallId
            : undefined
    addContentTo(largeId, kind, smallId)
  }

  function removeLarge(id: string) {
    const next = modules.filter((item) => item.id !== id)
    setModules(next)
    if (selected && (selected.type === 'large' ? selected.id === id : selected.largeId === id)) {
      setSelected(next[0] ? { type: 'large', id: next[0].id } : null)
    }
  }

  function moveLarge(id: string, delta: -1 | 1) {
    setModules((current) => {
      const index = current.findIndex((item) => item.id === id)
      const target = index + delta
      if (index < 0 || target < 0 || target >= current.length) return current
      const copy = [...current]
      const [item] = copy.splice(index, 1)
      if (!item) return current
      copy.splice(target, 0, item)
      return copy
    })
  }

  function patchLarge(id: string, patch: Partial<LargeModule>) {
    setModules((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item))
    )
  }

  function patchSmall(
    largeId: string,
    smallId: string,
    patch: Partial<SmallModule>
  ) {
    setModules((current) =>
      current.map((large) =>
        large.id !== largeId
          ? large
          : {
              ...large,
              children: large.children.map((child) =>
                isSmall(child) && child.id === smallId
                  ? { ...child, ...patch }
                  : child
              ),
            }
      )
    )
  }

  function patchContent(
    largeId: string,
    contentId: string,
    patch: Partial<ContentElement>,
    smallId?: string
  ) {
    setModules((current) =>
      current.map((large) => {
        if (large.id !== largeId) return large
        if (smallId) {
          return {
            ...large,
            children: large.children.map((child) =>
              isSmall(child) && child.id === smallId
                ? {
                    ...child,
                    children: child.children.map((el) =>
                      el.id === contentId ? { ...el, ...patch } : el
                    ),
                  }
                : child
            ),
          }
        }
        return {
          ...large,
          children: large.children.map((child) =>
            isContent(child) && child.id === contentId
              ? { ...child, ...patch }
              : child
          ),
        }
      })
    )
  }

  function removeChild(largeId: string, childId: string, smallId?: string) {
    setModules((current) =>
      current.map((large) => {
        if (large.id !== largeId) return large
        if (smallId) {
          return {
            ...large,
            children: large.children.map((child) =>
              isSmall(child) && child.id === smallId
                ? {
                    ...child,
                    children: child.children.filter((el) => el.id !== childId),
                  }
                : child
            ),
          }
        }
        return {
          ...large,
          children: large.children.filter((child) => child.id !== childId),
        }
      })
    )
    setSelected({ type: 'large', id: largeId })
  }

  function resetLayout() {
    setModules([])
    setSelected(null)
    setPropTab('module')
  }

  function onDragStart(event: DragStartEvent) {
    const data = event.active.data.current as { kind?: PaletteKind } | undefined
    setActiveDrag(data?.kind ?? null)
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveDrag(null)
    const kind = (event.active.data.current as { kind?: PaletteKind } | undefined)
      ?.kind
    if (!kind) return
    const overId = event.over?.id ? String(event.over.id) : 'canvas'
    if (overId === 'canvas' && kind !== 'large') {
      toast.message(t('messages.needLargeFirst'))
      return
    }
    if (overId.startsWith('small:') && (kind === 'large' || kind === 'small')) {
      toast.message(t('messages.contentOnlyInSmall'))
      return
    }
    if (overId.startsWith('large:') && kind === 'large') {
      addLarge(true)
      return
    }
    placePalette(kind, overId === 'canvas' ? undefined : overId)
  }

  async function onUploadFiles(fileList: FileList | null) {
    if (
      !fileList?.length ||
      !selection.content ||
      !selected ||
      selected.type !== 'content'
    ) {
      return
    }
    const largeId = selected.largeId
    const contentId = selected.id
    const smallId = selected.smallId
    const previous = selection.content.files
    try {
      toast.message(t('messages.uploadingMedia'))
      const uploaded: MediaFile[] = []
      for (const file of [...fileList]) {
        const meta = await uploadFile(file, 'banner')
        uploaded.push({
          id: uid('file'),
          name: file.name,
          url: meta.accessUrl,
          fileId: meta.id,
          kind: file.type.startsWith('image/') ? 'image' : 'file',
          sizeLabel:
            file.size > 1024 * 1024
              ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.max(1, Math.round(file.size / 1024))} KB`,
        })
      }
      patchContent(
        largeId,
        contentId,
        { files: [...previous, ...uploaded] },
        smallId
      )
      toast.success(t('messages.uploadMediaDone'))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('common.error')
      )
    }
  }

  const canSend =
    title.trim().length > 0 &&
    (audience === 'all' ||
      (audience === 'users' && userIds.length > 0) ||
      (audience === 'departments' && departmentIds.length > 0) ||
      (audience === 'positions' && positionIds.length > 0))

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveDrag(null)}
    >
      <div className='mx-auto flex w-full max-w-[1736px] flex-col gap-space-lg pb-16'>
        <SurfaceCard className='p-space-md'>
          <div className='flex flex-col justify-between gap-space-md md:flex-row md:items-center'>
            <div className='flex min-w-0 flex-col gap-1'>
              <div className='flex flex-wrap items-center gap-space-xs font-body-sm text-foreground-muted-light'>
                <Link
                  to='/messages/inbox'
                  className='inline-flex items-center gap-1 font-body-md-medium text-secondary transition-colors hover:text-on-surface'
                >
                  <MaterialIcon name='arrow_back' size={16} />
                  {t('messages.backInbox')}
                </Link>
                <span className='text-outline-variant'>/</span>
                <span>{t('nav.messages')}</span>
                <span className='text-outline-variant'>/</span>
                <span className='font-body-md-medium text-on-surface'>
                  {t('messages.crumbCompose')}
                </span>
              </div>
              <div className='mt-0.5 flex flex-wrap items-center gap-2'>
                <h1 className='font-headline-sm text-foreground-light'>
                  {t('messages.workbenchTitle')}
                </h1>
                <Badge className='rounded-full bg-surface-container-high font-code-sm text-on-surface-variant'>
                  v2.4 Canvas
                </Badge>
              </div>
              <p className='font-body-sm text-foreground-muted-light'>
                {t('messages.composeHint')}
              </p>
            </div>
            <div className='flex flex-wrap items-center gap-space-sm self-start md:self-auto'>
              <span className='mr-1 inline-flex items-center gap-1.5 rounded-lg bg-surface-muted-light px-3 py-1.5 font-label-sm text-foreground-muted-light'>
                <span className='h-2 w-2 animate-pulse rounded-full bg-status-success' />
                {t('messages.draftSaved')} {savedAt}
              </span>
              <Link
                to='/messages/drafts'
                className='inline-flex items-center gap-1 rounded-lg bg-surface-subtle-light px-3.5 py-1.5 font-label-md text-on-surface transition-colors hover:bg-surface-container'
              >
                <MaterialIcon name='draft' size={18} />
                {t('messages.openDrafts')}
              </Link>
              <button
                type='button'
                className='inline-flex items-center gap-1 rounded-lg bg-surface-subtle-light px-3.5 py-1.5 font-label-md text-on-surface transition-colors hover:bg-surface-container'
                onClick={() => setShowPreview(true)}
              >
                <MaterialIcon name='visibility' size={18} />
                {t('messages.previewEffect')}
              </button>
              <button
                type='button'
                disabled={!draftHydrated || saveServerDraft.isPending}
                className='inline-flex items-center gap-1 rounded-lg bg-surface-container-low px-3.5 py-1.5 font-label-md text-on-surface transition-colors hover:bg-surface-container-high disabled:opacity-50'
                onClick={() => saveServerDraft.mutate()}
              >
                <MaterialIcon name='save' size={18} />
                {t('messages.saveDraft')}
              </button>
              <button
                type='button'
                disabled={!canSend || !draftHydrated || send.isPending}
                className='inline-flex items-center gap-1.5 rounded-lg bg-secondary px-4 py-1.5 font-label-md text-on-secondary shadow-sm transition-all hover:bg-secondary-container active:scale-95 disabled:opacity-50'
                onClick={() => setShowConfirmSend(true)}
              >
                <MaterialIcon name='send' size={18} />
                {t('messages.broadcast')}
              </button>
            </div>
          </div>
        </SurfaceCard>

        <div className='grid grid-cols-12 items-start gap-space-md'>
          <div className='col-span-12 lg:col-span-3'>
            <PalettePanel
              moduleCount={modules.length}
              onClick={placePalette}
              onReset={resetLayout}
              t={t}
            />
          </div>

          <div className='col-span-12 flex flex-col gap-space-md lg:col-span-6'>
            <BasicsCard
              t={t}
              title={title}
              setTitle={setTitle}
              category={category}
              setCategory={setCategory}
              priority={priority}
              setPriority={setPriority}
              audience={audience}
              setAudience={setAudience}
              userIds={userIds}
              setUserIds={setUserIds}
              departmentIds={departmentIds}
              setDepartmentIds={setDepartmentIds}
              positionIds={positionIds}
              setPositionIds={setPositionIds}
              usersSeeded={usersSeeded}
              departmentsSeeded={departmentsSeeded}
              positionsSeeded={positionsSeeded}
              usersPending={users.isPending}
              departmentsPending={departments.isPending}
              positionsPending={positions.isPending}
            />

            <SurfaceCard className='flex flex-col gap-space-md p-space-md'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex flex-wrap items-center gap-2'>
                  <h2 className='font-headline-sm text-foreground-light'>
                    {t('messages.canvas')}
                  </h2>
                  <span className='rounded-full bg-secondary-fixed/50 px-2 py-0.5 font-label-sm text-secondary'>
                    {t('messages.canvasSummary', {
                      sections: modules.length,
                      mounted,
                    })}
                  </span>
                </div>
                <div className='flex flex-wrap items-center gap-2'>
                  {STYLES.map((item) => (
                    <button
                      key={item.id}
                      type='button'
                      onClick={() => setCanvasStyle(item.id)}
                      className={cn(
                        'rounded-lg px-2.5 py-1 font-label-sm',
                        canvasStyle === item.id
                          ? 'bg-secondary-fixed text-on-secondary-fixed'
                          : 'bg-surface-subtle-light text-foreground-muted-light hover:text-on-surface'
                      )}
                    >
                      {t(item.key)}
                    </button>
                  ))}
                  <button
                    type='button'
                    onClick={() => setShowTree((value) => !value)}
                    className='rounded-lg bg-surface-subtle-light px-2.5 py-1 font-label-sm text-foreground-muted-light hover:text-on-surface'
                  >
                    {t('messages.treeView')}
                  </button>
                </div>
              </div>

              {showTree ? (
                <TreeView
                  modules={modules}
                  selected={selected}
                  onSelect={setSelected}
                />
              ) : null}

              <CanvasDropZone>
                {modules.length === 0 ? (
                  <EmptyPanel
                    title={t('messages.emptyModules')}
                    description={t('messages.addHere')}
                  />
                ) : (
                  modules.map((large, index) => (
                    <LargeModuleCard
                      key={large.id}
                      module={large}
                      index={index}
                      selected={selected}
                      onSelect={setSelected}
                      onMove={moveLarge}
                      onRemove={removeLarge}
                      onRemoveChild={removeChild}
                    />
                  ))
                )}
                <button
                  type='button'
                  onClick={() => addLarge(true)}
                  className='group flex w-full flex-col items-center justify-center gap-2 rounded-xl bg-surface-container-low/40 py-6 text-foreground-muted-light transition-all hover:bg-surface-container-high/60 hover:text-secondary'
                >
                  <span className='flex h-10 w-10 items-center justify-center rounded-full bg-surface-container-lowest shadow-xs transition-colors group-hover:bg-secondary group-hover:text-on-secondary'>
                    <MaterialIcon name='add' size={22} />
                  </span>
                  <span className='font-body-md-medium'>
                    {t('messages.addHere')}
                  </span>
                  <span className='font-label-sm text-foreground-muted-light'>
                    {t('messages.moduleLimit')}
                  </span>
                </button>
              </CanvasDropZone>
            </SurfaceCard>
          </div>

          <div className='col-span-12 lg:col-span-3'>
            <PropsPanel
              t={t}
              propTab={propTab}
              setPropTab={setPropTab}
              selection={selection}
              selected={selected}
              templateName={templateName}
              setTemplateName={setTemplateName}
              channels={channels}
              setChannels={setChannels}
              patchLarge={patchLarge}
              patchSmall={patchSmall}
              patchContent={patchContent}
              fileInputRef={fileInputRef}
              onPickFiles={() => fileInputRef.current?.click()}
            />
          </div>
        </div>

        <input
          ref={fileInputRef}
          type='file'
          multiple
          accept='image/*,.pdf,.doc,.docx,.xls,.xlsx,.zip'
          className='hidden'
          onChange={(event) => {
            onUploadFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </div>

      <DragOverlay>
        {activeDrag ? (
          <div className='rounded-lg bg-surface-container-lowest px-3 py-2 font-body-sm shadow-lg ring-1 ring-secondary/30'>
            {t(
              STRUCTURE_PALETTE.find((item) => item.kind === activeDrag)?.key ??
                CONTENT_PALETTE.find((item) => item.kind === activeDrag)?.key ??
                'messages.modules'
            )}
          </div>
        ) : null}
      </DragOverlay>

      <Dialog
        open={showPreview}
        onClose={() => setShowPreview(false)}
        className='max-w-2xl'
        title={t('messages.previewEffect')}
        description={title.trim() || t('messages.emptyModules')}
        footer={
          <Button variant='outline' onClick={() => setShowPreview(false)}>
            {t('common.close')}
          </Button>
        }
      >
        <MarkdownBody content={content || t('messages.emptyModules')} />
      </Dialog>

      <Dialog
        open={showConfirmSend}
        onClose={() => setShowConfirmSend(false)}
        title={t('messages.confirmSendTitle')}
        description={t('messages.confirmSendHint')}
        footer={
          <>
            <Button
              variant='secondary'
              onClick={() => setShowConfirmSend(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              className='bg-secondary text-on-secondary hover:bg-secondary-container'
              disabled={!canSend}
              isLoading={send.isPending}
              onClick={() => send.mutate(buildSendDraft())}
            >
              <MaterialIcon name='send' size={16} />
              {t('messages.confirmSendAction')}
            </Button>
          </>
        }
      >
        <div className='flex flex-col gap-2 font-body-sm text-on-surface'>
          <div>
            <span className='text-foreground-muted-light'>
              {t('messages.title')}：
            </span>
            {title.trim() || t('common.dash')}
          </div>
          <div>
            <span className='text-foreground-muted-light'>
              {t('messages.audience')}：
            </span>
            {t(
              AUDIENCE.find((item) => item.value === audience)?.label ??
                'messages.everyone'
            )}
          </div>
        </div>
      </Dialog>
    </DndContext>
  )
}

function PalettePanel({
  moduleCount,
  onClick,
  onReset,
  t,
}: {
  moduleCount: number
  onClick: (kind: PaletteKind) => void
  onReset: () => void
  t: (key: string) => string
}) {
  const [showHints, setShowHints] = useState(false)

  return (
    <SurfaceCard className='flex flex-col gap-space-md p-space-md xl:sticky xl:top-20'>
      <div className='flex items-start justify-between gap-2'>
        <div className='min-w-0'>
          <h2 className='font-headline-sm text-foreground-light'>
            {t('messages.modules')}
          </h2>
          <p className='mt-0.5 font-label-sm text-foreground-muted-light'>
            {t('messages.paletteHint')}
          </p>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type='button'
              aria-pressed={showHints}
              aria-label={
                showHints
                  ? t('messages.hideHints')
                  : t('messages.showHints')
              }
              onClick={() => setShowHints((value) => !value)}
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                showHints
                  ? 'bg-secondary-fixed text-on-secondary-fixed'
                  : 'bg-surface-subtle-light text-foreground-muted-light hover:bg-surface-container hover:text-on-surface'
              )}
            >
              <MaterialIcon
                name={showHints ? 'unfold_less' : 'info'}
                size={18}
              />
            </button>
          </TooltipTrigger>
          <TooltipContent side='left'>
            {showHints ? t('messages.hideHints') : t('messages.showHints')}
          </TooltipContent>
        </Tooltip>
      </div>
      <div className='flex flex-col gap-2'>
        <div className='flex items-center gap-1 px-1 font-label-sm tracking-wider text-foreground-muted-light uppercase'>
          <MaterialIcon name='schema' size={14} />
          {t('messages.structure')}
        </div>
        {STRUCTURE_PALETTE.map((item) => (
          <PaletteItem
            key={item.kind}
            kind={item.kind}
            mark={t(item.mark)}
            title={t(item.key)}
            hint={t(item.hint)}
            showHint={showHints}
            disabled={item.kind === 'large' && moduleCount >= LIMIT}
            onClick={() => onClick(item.kind)}
          />
        ))}
      </div>
      <div className='flex flex-col gap-2'>
        <div className='flex items-center gap-1 px-1 font-label-sm tracking-wider text-foreground-muted-light uppercase'>
          <MaterialIcon name='category' size={14} />
          {t('messages.content')}
        </div>
        {CONTENT_PALETTE.map((item) => (
          <PaletteItem
            key={item.kind}
            kind={item.kind}
            mark={t(item.mark)}
            title={t(item.key)}
            hint={t(item.hint)}
            showHint={showHints}
            highlight={item.kind === 'media'}
            onClick={() => onClick(item.kind)}
          />
        ))}
      </div>
      <div className='flex items-center justify-between border-t border-border-light/60 pt-space-xs font-label-sm text-foreground-muted-light'>
        <span>
          {t('messages.moduleLimit')} · {moduleCount}/{LIMIT}
        </span>
        <button
          type='button'
          className='text-secondary hover:underline'
          onClick={onReset}
        >
          {t('messages.resetLayout')}
        </button>
      </div>
    </SurfaceCard>
  )
}

function PaletteItem({
  kind,
  mark,
  title,
  hint,
  showHint,
  highlight,
  disabled,
  onClick,
}: {
  kind: PaletteKind
  mark: string
  title: string
  hint: string
  showHint: boolean
  highlight?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `palette-${kind}`,
    data: { kind },
    disabled,
  })

  const item = (
    <button
      ref={setNodeRef}
      type='button'
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'group flex w-full cursor-grab items-center gap-3 rounded-lg p-2.5 text-left shadow-xs transition-colors active:cursor-grabbing disabled:opacity-50',
        highlight
          ? 'bg-secondary-fixed/50 ring-1 ring-secondary/20 hover:bg-secondary-fixed'
          : 'bg-surface-subtle-light hover:bg-surface-container',
        isDragging && 'opacity-40'
      )}
      {...listeners}
      {...attributes}
    >
      <span
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-headline-sm',
          MARK_TONE[kind]
        )}
      >
        {mark}
      </span>
      <span className='min-w-0 flex-1'>
        <span className='flex items-center gap-1.5'>
          <span className='font-body-md-medium text-on-surface'>{title}</span>
          {highlight ? (
            <span className='rounded bg-secondary px-1.5 py-0.5 font-label-sm text-[10px] text-on-secondary'>
              重点
            </span>
          ) : null}
        </span>
        {showHint ? (
          <span className='mt-0.5 block font-label-sm leading-snug text-foreground-muted-light'>
            {hint}
          </span>
        ) : null}
      </span>
      <MaterialIcon
        name='add_circle'
        size={18}
        className={cn(
          'shrink-0 text-outline-variant group-hover:text-secondary',
          highlight && 'text-secondary'
        )}
      />
    </button>
  )

  if (showHint) return item

  return (
    <Tooltip>
      <TooltipTrigger asChild>{item}</TooltipTrigger>
      <TooltipContent side='right' className='max-w-[220px] text-left'>
        <p className='font-body-md-medium'>{title}</p>
        <p className='mt-0.5 text-background/80'>{hint}</p>
      </TooltipContent>
    </Tooltip>
  )
}

function CanvasDropZone({ children }: { children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'canvas' })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex flex-col gap-space-md rounded-xl p-1 transition-colors',
        isOver && 'bg-secondary-fixed/20'
      )}
    >
      {children}
    </div>
  )
}

function LargeModuleCard({
  module,
  index,
  selected,
  onSelect,
  onMove,
  onRemove,
  onRemoveChild,
}: {
  module: LargeModule
  index: number
  selected: Selection | null
  onSelect: (value: Selection) => void
  onMove: (id: string, delta: -1 | 1) => void
  onRemove: (id: string) => void
  onRemoveChild: (largeId: string, childId: string, smallId?: string) => void
}) {
  const { t } = useTranslation()
  const active =
    selected?.type === 'large'
      ? selected.id === module.id
      : selected?.largeId === module.id
  const { setNodeRef, isOver } = useDroppable({ id: `large:${module.id}` })

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'group relative flex flex-col gap-space-md rounded-xl p-space-md shadow-xs transition-all',
        active
          ? 'bg-surface-light ring-2 ring-secondary'
          : 'bg-surface-container-low/40 hover:shadow-sm',
        isOver && 'ring-2 ring-secondary/50'
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between pb-space-xs',
          active ? 'border-b border-border-light/70' : 'border-b border-border-light/50'
        )}
      >
        <button
          type='button'
          className='flex min-w-0 items-center gap-2 text-left'
          onClick={() => onSelect({ type: 'large', id: module.id })}
        >
          <MaterialIcon
            name='drag_indicator'
            size={18}
            className='cursor-grab text-outline-variant'
          />
          <span
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded font-label-sm font-bold',
              active
                ? 'bg-secondary-fixed text-on-secondary-fixed'
                : 'bg-surface-container-high text-on-surface-variant'
            )}
          >
            大
          </span>
          <span className='truncate font-body-md-medium font-semibold text-on-surface'>
            {module.title || `模块 ${String(index + 1).padStart(2, '0')}`}
          </span>
          {selected?.type === 'large' && selected.id === module.id ? (
            <span className='rounded bg-secondary px-1.5 py-0.5 font-label-sm text-[10px] text-on-secondary'>
              {t('messages.selectedNow')}
            </span>
          ) : null}
        </button>
        <div className='flex items-center gap-1'>
          <IconBtn
            name='arrow_upward'
            title={t('messages.moveUp')}
            onClick={() => onMove(module.id, -1)}
          />
          <IconBtn
            name='arrow_downward'
            title={t('messages.moveDown')}
            onClick={() => onMove(module.id, 1)}
          />
          <IconBtn
            name='delete'
            title={t('common.delete')}
            danger
            onClick={() => onRemove(module.id)}
          />
        </div>
      </div>

      {module.children.map((child) =>
        isSmall(child) ? (
          <SmallModuleCard
            key={child.id}
            largeId={module.id}
            module={child}
            selected={selected}
            onSelect={onSelect}
            onRemove={() => onRemoveChild(module.id, child.id)}
            onRemoveContent={(contentId) =>
              onRemoveChild(module.id, contentId, child.id)
            }
          />
        ) : (
          <ContentPreview
            key={child.id}
            element={child}
            active={
              selected?.type === 'content' &&
              selected.id === child.id &&
              !selected.smallId
            }
            onSelect={() =>
              onSelect({ type: 'content', largeId: module.id, id: child.id })
            }
            onRemove={() => onRemoveChild(module.id, child.id)}
          />
        )
      )}

      <div
        className={cn(
          'flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 font-label-sm text-foreground-muted-light transition-all',
          isOver
            ? 'bg-secondary-fixed/30 text-secondary'
            : 'bg-surface-container-low/60 hover:bg-secondary-fixed/30 hover:text-secondary'
        )}
      >
        <MaterialIcon name='add' size={18} />
        <span>{t('messages.dropIntoLarge')}</span>
      </div>
    </div>
  )
}

function SmallModuleCard({
  largeId,
  module,
  selected,
  onSelect,
  onRemove,
  onRemoveContent,
}: {
  largeId: string
  module: SmallModule
  selected: Selection | null
  onSelect: (value: Selection) => void
  onRemove: () => void
  onRemoveContent: (contentId: string) => void
}) {
  const { t } = useTranslation()
  const active = selected?.type === 'small' && selected.id === module.id
  const { setNodeRef, isOver } = useDroppable({ id: `small:${module.id}` })

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex flex-col gap-2 rounded-lg border border-border-light/70 bg-surface-container-lowest p-3',
        active && 'ring-2 ring-secondary/40',
        isOver && 'bg-secondary-fixed/20'
      )}
    >
      <div className='flex items-center justify-between'>
        <button
          type='button'
          className='flex items-center gap-2 text-left'
          onClick={() => onSelect({ type: 'small', largeId, id: module.id })}
        >
          <span className='flex h-5 w-5 items-center justify-center rounded bg-primary-fixed font-label-sm font-bold text-on-primary-fixed'>
            小
          </span>
          <span className='font-body-md-medium text-on-surface'>
            {module.title}
          </span>
        </button>
        <IconBtn name='delete' danger onClick={onRemove} />
      </div>
      {module.children.map((el) => (
        <ContentPreview
          key={el.id}
          element={el}
          active={selected?.type === 'content' && selected.id === el.id}
          onSelect={() =>
            onSelect({
              type: 'content',
              largeId,
              smallId: module.id,
              id: el.id,
            })
          }
          onRemove={() => onRemoveContent(el.id)}
        />
      ))}
      <div className='flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-surface-subtle-light/80 px-4 py-2.5 font-label-sm text-foreground-muted-light transition-all hover:bg-surface-container'>
        <MaterialIcon name='add' size={16} />
        {t('messages.dropIntoSmall')}
      </div>
    </div>
  )
}

function ContentPreview({
  element,
  active,
  onSelect,
  onRemove,
}: {
  element: ContentElement
  active: boolean
  onSelect: () => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  return (
    <div
      role='button'
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onSelect()
      }}
      className={cn(
        'rounded-lg p-space-sm text-left transition-colors',
        element.kind === 'media'
          ? 'border border-border-light/70 bg-surface-muted-light p-3.5'
          : element.kind === 'alert'
            ? 'bg-status-warning-bg-light p-3'
            : 'bg-surface-container-low',
        active &&
          element.kind !== 'alert' &&
          'ring-1 ring-secondary/30'
      )}
    >
      <div className='mb-1 flex items-center justify-between gap-2 font-label-sm text-foreground-muted-light'>
        <span className='inline-flex items-center gap-1'>
          <MaterialIcon
            name={
              element.kind === 'text'
                ? 'notes'
                : element.kind === 'kv'
                  ? 'list'
                  : element.kind === 'table'
                    ? 'table'
                    : element.kind === 'media'
                      ? 'perm_media'
                      : 'warning'
            }
            size={16}
            className={element.kind === 'media' ? 'text-secondary' : undefined}
          />
          <span
            className={cn(
              element.kind === 'media' &&
                'font-body-md-medium text-on-surface'
            )}
          >
            {element.title ||
              t(
                element.kind === 'media'
                  ? 'messages.blockImage'
                  : element.kind === 'text'
                    ? 'messages.blockText'
                    : element.kind === 'kv'
                      ? 'messages.blockKv'
                      : element.kind === 'table'
                        ? 'messages.blockTable'
                        : 'messages.blockAlert'
              )}
          </span>
        </span>
        <IconBtn name='delete' danger onClick={onRemove} />
      </div>
      {element.kind === 'text' ? (
        <p className='font-body-md leading-relaxed text-on-surface'>
          {element.body || t('messages.emptyModules')}
        </p>
      ) : null}
      {element.kind === 'alert' ? (
        <div className='flex items-start gap-2.5'>
          <MaterialIcon
            name='warning'
            size={20}
            className='mt-0.5 shrink-0 text-status-warning'
          />
          <div>
            <div className='font-body-md-medium leading-snug text-status-warning'>
              {element.title}
            </div>
            <p className='mt-0.5 font-body-sm text-on-surface-variant'>
              {element.body}
            </p>
          </div>
        </div>
      ) : null}
      {element.kind === 'kv' ? (
        <dl className='grid gap-1.5'>
          {element.kvItems.map((item, index) => (
            <div
              key={`${item.label}-${index}`}
              className='grid grid-cols-[120px_minmax(0,1fr)] gap-2 font-body-sm'
            >
              <dt className='text-foreground-muted-light'>{item.label}</dt>
              <dd className='text-on-surface'>{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {element.kind === 'table' ? (
        <div className='overflow-x-auto rounded-lg bg-surface-light shadow-xs'>
          <table className='w-full text-left font-body-sm'>
            <thead className='bg-surface-subtle-light font-label-sm text-foreground-muted-light uppercase'>
              <tr>
                {element.columns.map((col) => (
                  <th key={col} className='px-3 py-2.5'>
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className='divide-y divide-border-light/40'>
              {element.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className='px-3 py-2'>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {element.kind === 'media' ? (
        <div className='flex flex-col gap-2'>
          <span className='w-fit rounded-full bg-surface-container-high px-2 py-0.5 font-code-sm text-[11px] text-on-surface-variant'>
            {t('messages.mediaMounted', { count: element.files.length })}
          </span>
          {element.files.length === 0 ? (
            <div className='rounded-lg border border-dashed border-border-light px-3 py-6 text-center font-label-sm text-foreground-muted-light'>
              {t('messages.uploadMediaHint')}
            </div>
          ) : (
            <div className='flex flex-col gap-2'>
              {element.files.map((file) =>
                file.kind === 'image' ? (
                  <div
                    key={file.id}
                    className='overflow-hidden rounded-lg border border-border-light/60 bg-surface-subtle-light'
                  >
                    <img
                      src={file.url}
                      alt={file.name}
                      className='mx-auto block h-auto max-h-72 w-full max-w-full object-contain'
                    />
                    <div className='flex items-center justify-between gap-2 border-t border-border-light/60 px-2.5 py-1.5 font-label-sm'>
                      <span className='truncate'>{file.name}</span>
                      <span className='shrink-0 text-foreground-muted-light'>
                        {file.sizeLabel}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    key={file.id}
                    className='flex items-center justify-between gap-2 rounded-md bg-surface-subtle-light px-2.5 py-1.5 font-label-sm'
                  >
                    <span className='truncate'>{file.name}</span>
                    <span className='shrink-0 text-foreground-muted-light'>
                      {file.sizeLabel}
                    </span>
                  </div>
                )
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function PropsPanel({
  t,
  propTab,
  setPropTab,
  selection,
  selected,
  templateName,
  setTemplateName,
  channels,
  setChannels,
  patchLarge,
  patchSmall,
  patchContent,
  fileInputRef,
  onPickFiles,
}: {
  t: (key: string, options?: Record<string, unknown>) => string
  propTab: 'module' | 'global'
  setPropTab: (value: 'module' | 'global') => void
  selection: ReturnType<typeof findSelection>
  selected: Selection | null
  templateName: string
  setTemplateName: (value: string) => void
  channels: { mail: boolean; sms: boolean; im: boolean }
  setChannels: Dispatch<
    SetStateAction<{ mail: boolean; sms: boolean; im: boolean }>
  >
  patchLarge: (id: string, patch: Partial<LargeModule>) => void
  patchSmall: (
    largeId: string,
    smallId: string,
    patch: Partial<SmallModule>
  ) => void
  patchContent: (
    largeId: string,
    contentId: string,
    patch: Partial<ContentElement>,
    smallId?: string
  ) => void
  fileInputRef: RefObject<HTMLInputElement | null>
  onPickFiles: () => void
}) {
  void fileInputRef
  const panelRef = useRef<HTMLDivElement>(null)
  const [panelHeight, setPanelHeight] = useState<number>()

  useEffect(() => {
    const STICKY_TOP = 80
    const BOTTOM_GAP = 16

    function updateHeight() {
      const el = panelRef.current
      if (!el) return
      const top = el.getBoundingClientRect().top
      const available = window.innerHeight - Math.max(top, STICKY_TOP) - BOTTOM_GAP
      setPanelHeight(Math.max(280, Math.floor(available)))
    }

    updateHeight()
    window.addEventListener('scroll', updateHeight, { passive: true })
    window.addEventListener('resize', updateHeight)
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(updateHeight)
        : null
    if (panelRef.current) ro?.observe(panelRef.current)
    return () => {
      window.removeEventListener('scroll', updateHeight)
      window.removeEventListener('resize', updateHeight)
      ro?.disconnect()
    }
  }, [])

  return (
    <SurfaceCard
      ref={panelRef}
      style={
        panelHeight != null
          ? { height: panelHeight, maxHeight: panelHeight }
          : undefined
      }
      className='flex flex-col self-start overflow-hidden p-space-md xl:sticky xl:top-20'
    >
      <div className='mb-space-md flex shrink-0 items-center rounded-lg bg-surface-subtle-light p-1'>
        {(
          [
            ['module', t('messages.props')],
            ['global', t('messages.globalRules')],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type='button'
            onClick={() => setPropTab(id)}
            className={cn(
              'flex-1 rounded-md px-2 py-1.5 font-label-md transition-colors',
              propTab === id
                ? 'bg-surface-container-lowest font-semibold text-on-surface shadow-xs'
                : 'text-foreground-muted-light hover:text-on-surface'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 pb-4'>
        {propTab === 'global' ? (
          <div className='flex flex-col gap-3 pb-1'>
            <Field label={t('messages.saveTemplate')}>
              <Input
                className={composeFieldControlClass}
                value={templateName}
                onChange={(event) => setTemplateName(event.target.value)}
                placeholder='Q4-维护广播模版'
              />
            </Field>
            <div className='font-label-sm text-on-surface'>
              {t('messages.channels')}
            </div>
            {(
              [
                ['mail', 'messages.channelMail'],
                ['sms', 'messages.channelSms'],
                ['im', 'messages.channelIm'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className='flex items-center justify-between gap-2 rounded-lg bg-surface-subtle-light px-3 py-2'
              >
                <span className='font-body-sm text-on-surface'>{t(label)}</span>
                <Switch
                  checked={channels[key]}
                  onCheckedChange={(checked) =>
                    setChannels((current) => ({ ...current, [key]: checked }))
                  }
                />
              </label>
            ))}
          </div>
        ) : !selected ? (
          <EmptyPanel
            dense
            title={t('messages.emptyModules')}
            description={t('messages.paletteHint')}
          />
        ) : selected.type === 'large' && selection.large ? (
          <Field label={t('messages.moduleTitle')}>
            <Input
              className={composeFieldControlClass}
              value={selection.large.title}
              onChange={(event) =>
                patchLarge(selection.large!.id, { title: event.target.value })
              }
            />
          </Field>
        ) : selected.type === 'small' && selection.small ? (
          <Field label={t('messages.moduleTitle')}>
            <Input
              className={composeFieldControlClass}
              value={selection.small.title}
              onChange={(event) =>
                patchSmall(selected.largeId, selected.id, {
                  title: event.target.value,
                })
              }
            />
          </Field>
        ) : selection.content && selected.type === 'content' ? (
          <ContentProps
            t={t}
            element={selection.content}
            onChange={(patch) =>
              patchContent(
                selected.largeId,
                selected.id,
                patch,
                selected.smallId
              )
            }
            onPickFiles={onPickFiles}
          />
        ) : (
          <EmptyPanel dense title={t('messages.emptyModules')} />
        )}
      </div>
    </SurfaceCard>
  )
}

function ContentProps({
  t,
  element,
  onChange,
  onPickFiles,
}: {
  t: (key: string, options?: Record<string, unknown>) => string
  element: ContentElement
  onChange: (patch: Partial<ContentElement>) => void
  onPickFiles: () => void
}) {
  if (element.kind === 'text') {
    return (
      <div className='flex flex-col gap-3'>
        <Field label={t('messages.textTitle')}>
          <Input
            className={composeFieldControlClass}
            value={element.title}
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </Field>
        <Field label={t('messages.textBody')}>
          <Textarea
            rows={8}
            className='rounded-lg border-transparent bg-surface-subtle-light shadow-none focus-visible:border-transparent focus-visible:bg-surface-container-lowest focus-visible:ring-2 focus-visible:ring-secondary/30'
            value={element.body}
            onChange={(event) => onChange({ body: event.target.value })}
          />
        </Field>
      </div>
    )
  }

  if (element.kind === 'alert') {
    return (
      <div className='flex flex-col gap-3'>
        <Field label={t('messages.alertTitle')}>
          <Input
            className={composeFieldControlClass}
            value={element.title}
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </Field>
        <Field label={t('messages.alertBody')}>
          <Textarea
            rows={5}
            className='rounded-lg border-transparent bg-surface-subtle-light shadow-none focus-visible:border-transparent focus-visible:bg-surface-container-lowest focus-visible:ring-2 focus-visible:ring-secondary/30'
            value={element.body}
            onChange={(event) => onChange({ body: event.target.value })}
          />
        </Field>
        <Field label={t('messages.alertTone')}>
          <div className='grid grid-cols-3 gap-1'>
            {(['warning', 'danger', 'info'] as AlertTone[]).map((tone) => (
              <button
                key={tone}
                type='button'
                onClick={() => onChange({ alertTone: tone })}
                className={cn(
                  'rounded-md px-2 py-1.5 font-label-sm',
                  element.alertTone === tone
                    ? 'bg-secondary-fixed text-on-secondary-fixed'
                    : 'bg-surface-subtle-light text-foreground-muted-light'
                )}
              >
                {t(`messages.tone${tone[0]!.toUpperCase()}${tone.slice(1)}`)}
              </button>
            ))}
          </div>
        </Field>
      </div>
    )
  }

  if (element.kind === 'kv') {
    return (
      <div className='flex flex-col gap-3'>
        <Field label={t('messages.moduleTitle')}>
          <Input
            className={composeFieldControlClass}
            value={element.title}
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </Field>
        {element.kvItems.map((item, index) => (
          <div key={index} className='grid grid-cols-2 gap-2'>
            <Input
              className={composeFieldControlClass}
              placeholder={t('messages.kvLabel')}
              value={item.label}
              onChange={(event) => {
                const next = element.kvItems.map((row, rowIndex) =>
                  rowIndex === index
                    ? { ...row, label: event.target.value }
                    : row
                )
                onChange({ kvItems: next })
              }}
            />
            <Input
              className={composeFieldControlClass}
              placeholder={t('messages.kvValue')}
              value={item.value}
              onChange={(event) => {
                const next = element.kvItems.map((row, rowIndex) =>
                  rowIndex === index
                    ? { ...row, value: event.target.value }
                    : row
                )
                onChange({ kvItems: next })
              }}
            />
          </div>
        ))}
        <Button
          variant='secondary'
          className='h-8'
          onClick={() =>
            onChange({
              kvItems: [...element.kvItems, { label: '', value: '' }],
            })
          }
        >
          + {t('messages.addKvRow')}
        </Button>
      </div>
    )
  }

  if (element.kind === 'table') {
    return (
      <TableVisualEditor
        t={t}
        columns={element.columns}
        rows={element.rows}
        onChange={onChange}
      />
    )
  }

  return (
    <div className='flex flex-col gap-3'>
      <Field label={t('messages.moduleTitle')}>
        <Input
          className={composeFieldControlClass}
          value={element.title}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </Field>
      <p className='font-label-sm text-foreground-muted-light'>
        {t('messages.mediaMarkdownHint')}
      </p>
      <Button variant='secondary' className='h-9' onClick={onPickFiles}>
        <MaterialIcon name='upload_file' size={16} />
        {t('messages.uploadMedia')}
      </Button>
      {element.files.length ? (
        <ul className='flex flex-col gap-1'>
          {element.files.map((file) => (
            <li
              key={file.id}
              className='flex items-center justify-between gap-2 rounded-md bg-surface-subtle-light px-2 py-1.5 font-label-sm'
            >
              <span className='truncate'>{file.name}</span>
              <button
                type='button'
                className='text-status-destructive'
                onClick={() =>
                  onChange({
                    files: element.files.filter((item) => item.id !== file.id),
                  })
                }
              >
                {t('common.delete')}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function BasicsCard({
  t,
  title,
  setTitle,
  category,
  setCategory,
  priority,
  setPriority,
  audience,
  setAudience,
  userIds,
  setUserIds,
  departmentIds,
  setDepartmentIds,
  positionIds,
  setPositionIds,
  usersSeeded,
  departmentsSeeded,
  positionsSeeded,
  usersPending,
  departmentsPending,
  positionsPending,
}: {
  t: (key: string, options?: Record<string, unknown>) => string
  title: string
  setTitle: (value: string) => void
  category: NotificationCategory
  setCategory: (value: NotificationCategory) => void
  priority: NotificationPriority
  setPriority: (value: NotificationPriority) => void
  audience: SendAudience
  setAudience: (value: SendAudience) => void
  userIds: string[]
  setUserIds: Dispatch<SetStateAction<string[]>>
  departmentIds: string[]
  setDepartmentIds: Dispatch<SetStateAction<string[]>>
  positionIds: string[]
  setPositionIds: Dispatch<SetStateAction<string[]>>
  usersSeeded: { items: User[] }
  departmentsSeeded: { items: Department[] }
  positionsSeeded: { items: Position[] }
  usersPending: boolean
  departmentsPending: boolean
  positionsPending: boolean
}) {
  return (
    <SurfaceCard className='flex flex-col gap-space-md p-space-md'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <span className='inline-flex items-center gap-1.5 font-label-md text-on-surface'>
          <MaterialIcon name='campaign' size={18} className='text-secondary' />
          {t('messages.basics')}
        </span>
        <span className='font-label-sm text-foreground-muted-light'>
          {t('messages.wsHint')}
        </span>
      </div>
      <div className='flex flex-col gap-2'>
        <div className='flex items-center justify-between'>
          <span className='font-label-sm text-on-surface'>
            {t('messages.title')}{' '}
            <span className='text-status-destructive'>*</span>
          </span>
          <span className='font-code-sm text-foreground-muted-light'>
            {t('messages.titleCount', { count: title.length, max: TITLE_MAX })}
          </span>
        </div>
        <Input
          maxLength={TITLE_MAX}
          value={title}
          placeholder={t('messages.titlePlaceholder')}
          className='h-10 rounded-lg border-transparent bg-surface-subtle-light shadow-none outline-none placeholder:text-outline focus-visible:border-transparent focus-visible:bg-surface-container-lowest focus-visible:ring-2 focus-visible:ring-secondary/30'
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <div className='grid gap-space-md sm:grid-cols-2'>
        <TagGroup
          label={t('messages.category')}
          value={category}
          options={[
            { id: 'notice', label: t('messages.filterNotice') },
            { id: 'todo', label: t('messages.filterTodo') },
          ]}
          onChange={setCategory}
        />
        <TagGroup
          label={t('messages.priority')}
          value={priority}
          warn='urgent'
          options={[
            { id: 'normal', label: t('messages.priorityNormal') },
            { id: 'urgent', label: t('messages.priorityUrgent') },
          ]}
          onChange={setPriority}
        />
      </div>
      <AudienceTargeting
        t={t}
        audience={audience}
        setAudience={setAudience}
        userIds={userIds}
        setUserIds={setUserIds}
        departmentIds={departmentIds}
        setDepartmentIds={setDepartmentIds}
        positionIds={positionIds}
        setPositionIds={setPositionIds}
        users={usersSeeded.items}
        departments={departmentsSeeded.items}
        positions={positionsSeeded.items}
        usersPending={usersPending}
        departmentsPending={departmentsPending}
        positionsPending={positionsPending}
      />
    </SurfaceCard>
  )
}

function TreeView({
  modules,
  selected,
  onSelect,
}: {
  modules: LargeModule[]
  selected: Selection | null
  onSelect: (value: Selection) => void
}) {
  return (
    <div className='rounded-lg bg-surface-subtle-light p-3 font-label-sm'>
      <ul className='flex flex-col gap-1'>
        {modules.map((large) => (
          <li key={large.id}>
            <button
              type='button'
              className={cn(
                'w-full rounded px-2 py-1 text-left hover:bg-surface-container',
                selected?.type === 'large' &&
                  selected.id === large.id &&
                  'bg-secondary-fixed/40'
              )}
              onClick={() => onSelect({ type: 'large', id: large.id })}
            >
              大 · {large.title}
            </button>
            <ul className='ml-4 flex flex-col gap-0.5'>
              {large.children.map((child) =>
                isSmall(child) ? (
                  <li key={child.id}>
                    <button
                      type='button'
                      className='w-full rounded px-2 py-1 text-left hover:bg-surface-container'
                      onClick={() =>
                        onSelect({
                          type: 'small',
                          largeId: large.id,
                          id: child.id,
                        })
                      }
                    >
                      小 · {child.title}
                    </button>
                  </li>
                ) : (
                  <li key={child.id}>
                    <button
                      type='button'
                      className='w-full rounded px-2 py-1 text-left hover:bg-surface-container'
                      onClick={() =>
                        onSelect({
                          type: 'content',
                          largeId: large.id,
                          id: child.id,
                        })
                      }
                    >
                      {child.kind} · {child.title}
                    </button>
                  </li>
                )
              )}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TagGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  warn,
}: {
  label: string
  value: T
  options: { id: T; label: string }[]
  onChange: (value: T) => void
  warn?: T
}) {
  return (
    <div className='flex flex-col gap-2'>
      <span className='font-label-sm text-foreground-muted-light'>{label}</span>
      <div className='flex items-center gap-1.5 rounded-lg bg-surface-subtle-light p-1'>
        {options.map((item) => {
          const active = value === item.id
          return (
            <button
              key={item.id}
              type='button'
              onClick={() => onChange(item.id)}
              className={cn(
                'flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 font-label-sm',
                active
                  ? item.id === warn
                    ? 'bg-status-warning-bg-light font-body-md-medium text-status-warning shadow-xs'
                    : 'bg-surface-container-lowest text-secondary shadow-xs'
                  : 'text-foreground-muted-light hover:text-on-surface'
              )}
            >
              {active && item.id !== warn ? (
                <span className='h-1.5 w-1.5 rounded-full bg-secondary' />
              ) : null}
              {item.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function buildDeptChildrenMap(departments: Department[]) {
  const children = new Map<string, Department[]>()
  for (const item of departments) {
    const key = item.parentId ?? '__root__'
    const list = children.get(key) ?? []
    list.push(item)
    children.set(key, list)
  }
  for (const list of children.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  }
  return children
}

function collectDescendantIds(
  rootId: string,
  childrenMap: Map<string, Department[]>
) {
  const result: string[] = []
  const stack = [rootId]
  while (stack.length) {
    const id = stack.pop()!
    result.push(id)
    for (const child of childrenMap.get(id) ?? []) stack.push(child.id)
  }
  return result
}

function AudienceTargeting({
  t,
  audience,
  setAudience,
  userIds,
  setUserIds,
  departmentIds,
  setDepartmentIds,
  positionIds,
  setPositionIds,
  users,
  departments,
  positions,
  usersPending,
  departmentsPending,
  positionsPending,
}: {
  t: (key: string, options?: Record<string, unknown>) => string
  audience: SendAudience
  setAudience: (value: SendAudience) => void
  userIds: string[]
  setUserIds: Dispatch<SetStateAction<string[]>>
  departmentIds: string[]
  setDepartmentIds: Dispatch<SetStateAction<string[]>>
  positionIds: string[]
  setPositionIds: Dispatch<SetStateAction<string[]>>
  users: User[]
  departments: Department[]
  positions: Position[]
  usersPending: boolean
  departmentsPending: boolean
  positionsPending: boolean
}) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [deptQuery, setDeptQuery] = useState('')
  const [posQuery, setPosQuery] = useState('')
  const [userQuery, setUserQuery] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    if (audience === 'all') setDrawerOpen(false)
  }, [audience])

  useEffect(() => {
    if (!departments.length || expanded.size) return
    const roots = departments
      .filter((item) => !item.parentId)
      .map((item) => item.id)
    const withChildren = departments
      .filter((item) => departments.some((child) => child.parentId === item.id))
      .map((item) => item.id)
    setExpanded(new Set([...roots, ...withChildren].slice(0, 8)))
  }, [departments, expanded.size])

  const childrenMap = useMemo(
    () => buildDeptChildrenMap(departments),
    [departments]
  )
  const deptById = useMemo(
    () => new Map(departments.map((item) => [item.id, item])),
    [departments]
  )
  const posById = useMemo(
    () => new Map(positions.map((item) => [item.id, item])),
    [positions]
  )
  const userById = useMemo(
    () => new Map(users.map((item) => [item.id, item])),
    [users]
  )

  const totalPeople = useMemo(() => {
    const fromUsers = users.length
    const fromDepts = departments.reduce((sum, item) => sum + (item.members || 0), 0)
    return Math.max(fromUsers, fromDepts, 1)
  }, [users.length, departments])

  const coverageCount = useMemo(() => {
    if (audience === 'all') return totalPeople
    if (audience === 'departments') {
      return departmentIds.reduce(
        (sum, id) => sum + (deptById.get(id)?.members ?? 0),
        0
      )
    }
    if (audience === 'positions') {
      return positionIds.reduce(
        (sum, id) => sum + (posById.get(id)?.members ?? 0),
        0
      )
    }
    return userIds.length
  }, [
    audience,
    totalPeople,
    departmentIds,
    positionIds,
    userIds.length,
    deptById,
    posById,
  ])

  const coverageRate =
    totalPeople > 0 ? ((coverageCount / totalPeople) * 100).toFixed(1) : '0.0'

  function selectMode(mode: SendAudience) {
    setAudience(mode)
    if (mode !== 'all') setDrawerOpen(true)
  }

  function resetCurrent() {
    if (audience === 'departments') setDepartmentIds([])
    if (audience === 'positions') setPositionIds([])
    if (audience === 'users') setUserIds([])
  }

  const selectedDepartments = departmentIds
    .map((id) => deptById.get(id))
    .filter((item): item is Department => Boolean(item))
  const selectedPositions = positionIds
    .map((id) => posById.get(id))
    .filter((item): item is Position => Boolean(item))
  const selectedUsers = userIds
    .map((id) => userById.get(id))
    .filter((item): item is User => Boolean(item))

  const drawerTitle =
    audience === 'departments'
      ? t('messages.drawerDeptTitle')
      : audience === 'positions'
        ? t('messages.drawerPosTitle')
        : t('messages.drawerUserTitle')

  function toggleExpandAll() {
    if (expanded.size >= departments.length) {
      setExpanded(new Set())
      return
    }
    setExpanded(new Set(departments.map((item) => item.id)))
  }

  function toggleDepartment(id: string, checked: boolean) {
    const ids = collectDescendantIds(id, childrenMap)
    setDepartmentIds((current) => {
      if (checked) return [...new Set([...current, ...ids])]
      const remove = new Set(ids)
      return current.filter((item) => !remove.has(item))
    })
  }

  const filteredDepartments = useMemo(() => {
    const q = deptQuery.trim().toLowerCase()
    if (!q) return departments
    return departments.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
    )
  }, [departments, deptQuery])

  const filteredPositions = useMemo(() => {
    const q = posQuery.trim().toLowerCase()
    if (!q) return positions
    return positions.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        (item.grade ?? '').toLowerCase().includes(q)
    )
  }, [positions, posQuery])

  const filteredUsers = useMemo(() => {
    const q = userQuery.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.username.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.phone.includes(q)
    )
  }, [users, userQuery])

  function modeMeta(mode: SendAudience) {
    if (mode === 'all') {
      return t('messages.everyoneMetaCount', {
        count: totalPeople.toLocaleString(),
      })
    }
    if (mode === 'departments') {
      return departmentIds.length
        ? t('messages.deptMetaSelected', {
            count: departmentIds.length,
            people: departmentIds.reduce(
              (sum, id) => sum + (deptById.get(id)?.members ?? 0),
              0
            ),
          })
        : t('messages.deptMeta')
    }
    if (mode === 'positions') {
      return positionIds.length
        ? t('messages.positionMetaSelected', {
            count: positionIds.length,
            people: positionIds.reduce(
              (sum, id) => sum + (posById.get(id)?.members ?? 0),
              0
            ),
          })
        : t('messages.positionMeta')
    }
    return userIds.length
      ? t('messages.userMetaSelected', { count: userIds.length })
      : t('messages.userMeta')
  }

  const rootDepartments = useMemo(() => {
    const roots = (childrenMap.get('__root__') ?? []).filter((item) =>
      filteredDepartments.some((row) => row.id === item.id) ||
      filteredDepartments.some((row) => {
        let cur: Department | undefined = row
        while (cur?.parentId) {
          if (cur.parentId === item.id) return true
          cur = deptById.get(cur.parentId)
        }
        return false
      })
    )
    if (deptQuery.trim()) {
      return filteredDepartments.filter(
        (item) =>
          !item.parentId ||
          !filteredDepartments.some((row) => row.id === item.parentId)
      )
    }
    return roots.length ? roots : filteredDepartments.filter((item) => !item.parentId)
  }, [childrenMap, filteredDepartments, deptQuery, deptById])

  return (
    <div className='mt-1 flex flex-col gap-2.5 border-t border-border-light/60 pt-1'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex items-center gap-1.5'>
          <span className='font-label-sm font-body-md-medium text-foreground-light'>
            {t('messages.audienceLocateRules')}
          </span>
          <span className='rounded bg-secondary-fixed px-1.5 py-0.5 font-code-sm text-[11px] text-on-secondary-fixed'>
            {t('messages.audienceMultiHint')}
          </span>
        </div>
        <span className='font-code-sm text-foreground-muted-light'>
          {t('messages.audienceCoverage', {
            count: coverageCount.toLocaleString(),
            rate: coverageRate,
          })}
        </span>
      </div>

      <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
        {AUDIENCE.map((item) => {
          const active = audience === item.value
          return (
            <button
              key={item.value}
              type='button'
              onClick={() => selectMode(item.value)}
              className={cn(
                'flex items-center gap-2 rounded-lg border p-2.5 text-left transition-all',
                active
                  ? 'border-secondary/20 bg-secondary-fixed/30 text-on-surface shadow-xs ring-2 ring-secondary'
                  : 'border-transparent bg-surface-subtle-light text-on-surface hover:bg-surface-container-low'
              )}
            >
              <MaterialIcon
                name={item.icon}
                size={20}
                className={
                  active ? 'text-secondary' : 'text-foreground-muted-light'
                }
              />
              <span className='min-w-0'>
                <span className='flex items-center gap-1'>
                  <span
                    className={cn(
                      'font-body-md-medium text-[13px]',
                      active ? 'font-semibold text-secondary' : 'text-on-surface'
                    )}
                  >
                    {t(item.label)}
                  </span>
                  {active && item.value !== 'all' ? (
                    <span className='h-1.5 w-1.5 rounded-full bg-secondary' />
                  ) : null}
                  {!active && item.value === 'users' && userIds.length ? (
                    <span className='rounded bg-surface-container-high px-1 py-0.5 font-code-sm text-[10px] text-on-surface-variant'>
                      {userIds.length}
                    </span>
                  ) : null}
                  {!active &&
                  item.value === 'positions' &&
                  positionIds.length ? (
                    <span className='rounded bg-status-info-bg-light px-1 py-0.5 font-code-sm text-[10px] text-status-info'>
                      {positionIds.length}
                    </span>
                  ) : null}
                </span>
                <span className='block truncate font-label-sm text-[11px] text-foreground-muted-light'>
                  {modeMeta(item.value)}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {audience === 'all' ? (
        <div className='rounded-xl border border-border-light/70 bg-surface-subtle-light/40 p-3 font-body-sm text-foreground-muted-light'>
          {t('messages.everyoneHint')}
        </div>
      ) : (
        <div className='flex flex-col gap-3 rounded-xl border border-border-light/70 bg-surface-subtle-light/40 p-3 transition-all'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='flex items-center gap-2'>
              <span className='font-label-sm font-body-md-medium text-foreground-light'>
                {audience === 'departments'
                  ? t('messages.selectedDepts')
                  : audience === 'positions'
                    ? t('messages.selectedPositions')
                    : t('messages.selectedUsers')}
              </span>
              <span className='flex items-center gap-0.5 font-label-sm text-status-success'>
                <MaterialIcon name='verified' size={14} />
                {t('messages.audienceCalibrated')}
              </span>
            </div>
            <div className='flex items-center gap-2'>
              <button
                type='button'
                onClick={resetCurrent}
                className='flex items-center gap-1 font-label-sm text-[12px] text-foreground-muted-light transition-colors hover:text-on-surface'
              >
                <MaterialIcon name='restart_alt' size={14} />
                {t('messages.resetAudience')}
              </button>
              <button
                type='button'
                onClick={() => setDrawerOpen(true)}
                className='inline-flex h-8 items-center gap-1 rounded-lg bg-secondary px-3 font-label-sm text-on-secondary shadow-xs transition-colors hover:bg-secondary-container'
              >
                <MaterialIcon name='edit_square' size={15} />
                {t('messages.openAudienceDrawer')}
              </button>
            </div>
          </div>

          {audience === 'departments' ? (
            selectedDepartments.length === 0 ? (
              <EmptyPanel
                dense
                title={t('messages.emptyAudienceSelection')}
                description={t('messages.emptyAudienceSelectionHint')}
              />
            ) : (
              <div className='flex flex-wrap items-center gap-1.5'>
                {selectedDepartments.map((item) => (
                  <span
                    key={item.id}
                    className='inline-flex items-center gap-1 rounded-full bg-secondary-fixed px-2 py-0.5 font-body-sm text-[12px] text-on-secondary-fixed'
                  >
                    {item.name} (
                    {t('messages.peopleCount', { count: item.members })})
                    <button
                      type='button'
                      className='hover:text-status-destructive'
                      onClick={() =>
                        setDepartmentIds((current) =>
                          current.filter((id) => id !== item.id)
                        )
                      }
                    >
                      <MaterialIcon name='close' size={13} />
                    </button>
                  </span>
                ))}
                <span className='ml-1 font-code-sm text-[11px] text-status-success'>
                  {t('messages.includeSubDepts')}
                </span>
              </div>
            )
          ) : null}

          {audience === 'positions' ? (
            selectedPositions.length === 0 ? (
              <EmptyPanel
                dense
                title={t('messages.emptyAudienceSelection')}
                description={t('messages.emptyAudienceSelectionHint')}
              />
            ) : (
              <div className='flex flex-wrap items-center gap-1.5'>
                {selectedPositions.map((item) => (
                  <span
                    key={item.id}
                    className='inline-flex items-center gap-1 rounded-full bg-secondary-fixed px-2 py-0.5 font-body-sm text-[12px] text-on-secondary-fixed'
                  >
                    {item.name}
                    <button
                      type='button'
                      className='hover:text-status-destructive'
                      onClick={() =>
                        setPositionIds((current) =>
                          current.filter((id) => id !== item.id)
                        )
                      }
                    >
                      <MaterialIcon name='close' size={13} />
                    </button>
                  </span>
                ))}
              </div>
            )
          ) : null}

          {audience === 'users' ? (
            selectedUsers.length === 0 ? (
              <EmptyPanel
                dense
                title={t('messages.emptyAudienceSelection')}
                description={t('messages.emptyAudienceSelectionHint')}
              />
            ) : (
              <div className='flex flex-wrap items-center gap-1.5'>
                {selectedUsers.map((user) => (
                  <div
                    key={user.id}
                    className='inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border-light bg-surface-container-lowest px-2.5 py-1.5 text-on-surface'
                  >
                    <UserIdentity
                      size='sm'
                      user={toUserIdentity(user)}
                      className='min-w-0'
                    />
                    <button
                      type='button'
                      className='ml-1 shrink-0 text-foreground-muted-light hover:text-status-destructive'
                      onClick={() =>
                        setUserIds((current) =>
                          current.filter((id) => id !== user.id)
                        )
                      }
                    >
                      <MaterialIcon name='close' size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : null}
        </div>
      )}

      <Sheet
        open={drawerOpen && audience !== 'all'}
        onClose={() => setDrawerOpen(false)}
        title={drawerTitle}
        description={t('messages.audienceDrawerHint')}
        className='max-w-[480px]'
        footer={
          <div className='flex justify-end gap-2'>
            <Button variant='outline' onClick={() => setDrawerOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => setDrawerOpen(false)}>
              {t('messages.confirmAudience')}
            </Button>
          </div>
        }
      >
        {audience === 'departments' ? (
          <DepartmentPicker
            t={t}
            pending={departmentsPending}
            query={deptQuery}
            setQuery={setDeptQuery}
            expanded={expanded}
            setExpanded={setExpanded}
            toggleExpandAll={toggleExpandAll}
            roots={rootDepartments}
            childrenMap={childrenMap}
            selectedIds={departmentIds}
            onToggle={toggleDepartment}
            forceFlat={Boolean(deptQuery.trim())}
            flatItems={filteredDepartments}
            selectedItems={selectedDepartments}
            onClear={() => setDepartmentIds([])}
            onRemove={(id) =>
              setDepartmentIds((current) =>
                current.filter((item) => item !== id)
              )
            }
            showSelectedFooter={false}
          />
        ) : null}
        {audience === 'positions' ? (
          <PositionPicker
            t={t}
            pending={positionsPending}
            query={posQuery}
            setQuery={setPosQuery}
            items={filteredPositions}
            selectedIds={positionIds}
            onToggle={(id, checked) =>
              setPositionIds((current) =>
                checked
                  ? [...current, id]
                  : current.filter((item) => item !== id)
              )
            }
            selectedItems={selectedPositions}
            onClear={() => setPositionIds([])}
            onRemove={(id) =>
              setPositionIds((current) =>
                current.filter((item) => item !== id)
              )
            }
            showSelectedFooter={false}
          />
        ) : null}
        {audience === 'users' ? (
          <UserPicker
            t={t}
            pending={usersPending}
            query={userQuery}
            setQuery={setUserQuery}
            items={filteredUsers}
            selectedIds={userIds}
            onToggle={(id, checked) =>
              setUserIds((current) =>
                checked
                  ? [...current, id]
                  : current.filter((item) => item !== id)
              )
            }
            selectedItems={selectedUsers}
            onClear={() => setUserIds([])}
            onRemove={(id) =>
              setUserIds((current) => current.filter((item) => item !== id))
            }
            onAddFirstMatch={() => {
              const first = filteredUsers[0]
              if (!first) return
              setUserIds((current) =>
                current.includes(first.id) ? current : [...current, first.id]
              )
            }}
            showSelectedFooter={false}
          />
        ) : null}
      </Sheet>
    </div>
  )
}

function DepartmentPicker({
  t,
  pending,
  query,
  setQuery,
  expanded,
  setExpanded,
  toggleExpandAll,
  roots,
  childrenMap,
  selectedIds,
  onToggle,
  forceFlat,
  flatItems,
  selectedItems,
  onClear,
  onRemove,
  showSelectedFooter = true,
}: {
  t: (key: string, options?: Record<string, unknown>) => string
  pending: boolean
  query: string
  setQuery: (value: string) => void
  expanded: Set<string>
  setExpanded: Dispatch<SetStateAction<Set<string>>>
  toggleExpandAll: () => void
  roots: Department[]
  childrenMap: Map<string, Department[]>
  selectedIds: string[]
  onToggle: (id: string, checked: boolean) => void
  forceFlat: boolean
  flatItems: Department[]
  selectedItems: Department[]
  onClear: () => void
  onRemove: (id: string) => void
  showSelectedFooter?: boolean
}) {
  if (pending) {
    return (
      <div className='rounded-lg bg-surface-container-lowest px-3 py-4 font-body-sm text-foreground-muted-light'>
        {t('common.loading')}
      </div>
    )
  }

  const selectedSet = new Set(selectedIds)

  function renderNode(item: Department, depth: number) {
    const kids = childrenMap.get(item.id) ?? []
    const childIds = collectDescendantIds(item.id, childrenMap).filter(
      (id) => id !== item.id
    )
    const selectedChildCount = childIds.filter((id) => selectedSet.has(id)).length
    const checked = selectedSet.has(item.id)
    const partial =
      !checked && selectedChildCount > 0 && selectedChildCount < childIds.length
    const isOpen = forceFlat || expanded.has(item.id)

    return (
      <div key={item.id} className='space-y-1'>
        <div
          className={cn(
            'flex items-center justify-between rounded p-1.5 transition-colors',
            checked
              ? 'border border-secondary/20 bg-secondary-fixed/20'
              : 'hover:bg-surface-subtle-light'
          )}
          style={{ marginLeft: depth > 0 ? Math.min(depth, 3) * 12 : 0 }}
        >
          <div className='flex min-w-0 items-center gap-2'>
            <Checkbox
              checked={partial ? 'indeterminate' : checked}
              onCheckedChange={(value) => onToggle(item.id, value === true)}
            />
            {kids.length && !forceFlat ? (
              <button
                type='button'
                className='text-foreground-muted-light hover:text-on-surface'
                onClick={() =>
                  setExpanded((current) => {
                    const next = new Set(current)
                    if (next.has(item.id)) next.delete(item.id)
                    else next.add(item.id)
                    return next
                  })
                }
              >
                <MaterialIcon
                  name={isOpen ? 'folder_open' : 'folder'}
                  size={16}
                  className={checked || partial ? 'text-secondary' : 'text-outline-variant'}
                />
              </button>
            ) : (
              <MaterialIcon
                name={depth > 0 ? 'subdirectory_arrow_right' : 'folder'}
                size={15}
                className={
                  checked ? 'text-secondary' : 'text-outline-variant'
                }
              />
            )}
            <span
              className={cn(
                'truncate font-body-sm text-on-surface',
                checked && 'font-body-md-medium'
              )}
            >
              {item.name}
            </span>
            {kids.length ? (
              <span className='rounded bg-surface-container-high px-1.5 py-0.5 font-code-sm text-[10px] text-foreground-muted-light'>
                {t('messages.deptChildMeta', {
                  groups: kids.length,
                  people: item.members,
                })}
              </span>
            ) : null}
          </div>
          <div className='flex shrink-0 items-center gap-2'>
            <span
              className={cn(
                'font-code-sm text-[11px]',
                checked
                  ? 'font-semibold text-secondary'
                  : 'text-foreground-muted-light'
              )}
            >
              {t('messages.peopleCount', { count: item.members })}
            </span>
            {partial ? (
              <span className='rounded bg-secondary-fixed/40 px-1.5 py-0.5 font-label-sm text-[11px] text-secondary'>
                {t('messages.partialSelected')}
              </span>
            ) : null}
          </div>
        </div>
        {isOpen && !forceFlat
          ? kids.map((child) => renderNode(child, depth + 1))
          : null}
      </div>
    )
  }

  return (
    <div className='flex flex-col gap-2.5'>
      <div className='flex items-center gap-2'>
        <div className='relative flex-1'>
          <MaterialIcon
            name='search'
            size={16}
            className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('messages.searchDeptPlaceholder')}
            className='h-8 rounded-lg border-border-light bg-surface-container-lowest pr-14 pl-8 shadow-none focus-visible:ring-2 focus-visible:ring-secondary/20'
          />
          <kbd className='pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-border-light/60 bg-surface-subtle-light px-1 py-0.5 font-code-sm text-[10px] text-foreground-muted-light'>
            Ctrl+F
          </kbd>
        </div>
        <button
          type='button'
          onClick={toggleExpandAll}
          className='flex h-8 items-center gap-1 rounded-lg border border-border-light bg-surface-container-lowest px-2.5 font-label-sm text-foreground-muted-light transition-colors hover:bg-surface-subtle-light hover:text-on-surface'
        >
          <MaterialIcon name='unfold_more' size={15} />
          {t('messages.expandAll')}
        </button>
      </div>

      <div className='max-h-[min(52vh,420px)] space-y-1 overflow-y-auto rounded-lg border border-border-light/60 bg-surface-container-lowest p-2'>
        {(forceFlat ? flatItems : roots).length === 0 ? (
          <EmptyPanel dense title={t('messages.emptyRecipients')} />
        ) : forceFlat ? (
          flatItems.map((item) => renderNode(item, 0))
        ) : (
          roots.map((item) => renderNode(item, 0))
        )}
      </div>

      {showSelectedFooter ? (
        <div className='flex flex-wrap items-center justify-between gap-2 pt-1'>
          <div className='flex flex-wrap items-center gap-1.5'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('messages.selectedDepts')}
            </span>
            {selectedItems.length === 0 ? (
              <span className='font-label-sm text-[11px] text-foreground-muted-light'>
                {t('common.dash')}
              </span>
            ) : (
              selectedItems.map((item) => (
                <span
                  key={item.id}
                  className='inline-flex items-center gap-1 rounded-full bg-secondary-fixed px-2 py-0.5 font-body-sm text-[12px] text-on-secondary-fixed'
                >
                  {item.name} ({t('messages.peopleCount', { count: item.members })})
                  <button
                    type='button'
                    className='hover:text-status-destructive'
                    onClick={() => onRemove(item.id)}
                  >
                    <MaterialIcon name='close' size={13} />
                  </button>
                </span>
              ))
            )}
            {selectedItems.length ? (
              <span className='ml-1 font-code-sm text-[11px] text-status-success'>
                {t('messages.includeSubDepts')}
              </span>
            ) : null}
          </div>
          <button
            type='button'
            onClick={onClear}
            className='font-label-sm text-foreground-muted-light hover:text-status-destructive'
          >
            {t('messages.clearSelection')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

function PositionPicker({
  t,
  pending,
  query,
  setQuery,
  items,
  selectedIds,
  onToggle,
  selectedItems,
  onClear,
  onRemove,
  showSelectedFooter = true,
}: {
  t: (key: string, options?: Record<string, unknown>) => string
  pending: boolean
  query: string
  setQuery: (value: string) => void
  items: Position[]
  selectedIds: string[]
  onToggle: (id: string, checked: boolean) => void
  selectedItems: Position[]
  onClear: () => void
  onRemove: (id: string) => void
  showSelectedFooter?: boolean
}) {
  if (pending) {
    return (
      <div className='rounded-lg bg-surface-container-lowest px-3 py-4 font-body-sm text-foreground-muted-light'>
        {t('common.loading')}
      </div>
    )
  }
  const selectedSet = new Set(selectedIds)

  return (
    <div className='flex flex-col gap-2.5'>
      <div className='flex items-center justify-between gap-2'>
        <div className='relative max-w-[240px] flex-1'>
          <MaterialIcon
            name='search'
            size={15}
            className='pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-foreground-muted-light'
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('messages.searchPosPlaceholder')}
            className='h-7 rounded border-border-light bg-surface-container-lowest pr-2 pl-6 text-[12px] shadow-none focus-visible:ring-1 focus-visible:ring-secondary/30'
          />
        </div>
      </div>
      <div className='grid max-h-[min(52vh,420px)] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2'>
        {items.length === 0 ? (
          <EmptyPanel dense title={t('messages.emptyRecipients')} />
        ) : (
          items.map((item) => {
            const checked = selectedSet.has(item.id)
            return (
              <label
                key={item.id}
                className={cn(
                  'flex cursor-pointer items-center justify-between rounded-lg border bg-surface-container-lowest p-2 transition-colors',
                  checked
                    ? 'border-secondary/30 shadow-xs'
                    : 'border-border-light/70 hover:bg-surface-subtle-light'
                )}
              >
                <span className='flex min-w-0 items-center gap-2'>
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(value) =>
                      onToggle(item.id, value === true)
                    }
                  />
                  <span className='min-w-0'>
                    <span className='block truncate font-body-md-medium font-body-sm text-on-surface'>
                      {item.name}
                    </span>
                    <span className='block truncate font-code-sm text-[11px] text-foreground-muted-light'>
                      {item.grade || item.code}
                      {item.department ? ` · ${item.department}` : ''}
                    </span>
                  </span>
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded px-1.5 py-0.5 font-code-sm text-[11px]',
                    checked
                      ? 'bg-secondary-fixed/50 text-on-secondary-fixed'
                      : 'bg-surface-subtle-light text-foreground-muted-light'
                  )}
                >
                  {t('messages.peopleCount', { count: item.members })}
                </span>
              </label>
            )
          })
        )}
      </div>
      {showSelectedFooter ? (
        <div className='flex flex-wrap items-center justify-between gap-2 pt-1'>
          <div className='flex flex-wrap items-center gap-1.5'>
            <span className='font-label-sm text-foreground-muted-light'>
              {t('messages.selectedPositions')}
            </span>
            {selectedItems.map((item) => (
              <span
                key={item.id}
                className='inline-flex items-center gap-1 rounded-full bg-secondary-fixed px-2 py-0.5 font-body-sm text-[12px] text-on-secondary-fixed'
              >
                {item.name}
                <button
                  type='button'
                  className='hover:text-status-destructive'
                  onClick={() => onRemove(item.id)}
                >
                  <MaterialIcon name='close' size={13} />
                </button>
              </span>
            ))}
          </div>
          <button
            type='button'
            onClick={onClear}
            className='font-label-sm text-foreground-muted-light hover:text-status-destructive'
          >
            {t('messages.clearSelection')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

function UserPicker({
  t,
  pending,
  query,
  setQuery,
  items,
  selectedIds,
  onToggle,
  selectedItems,
  onClear,
  onRemove,
  onAddFirstMatch,
  showSelectedFooter = true,
}: {
  t: (key: string, options?: Record<string, unknown>) => string
  pending: boolean
  query: string
  setQuery: (value: string) => void
  items: User[]
  selectedIds: string[]
  onToggle: (id: string, checked: boolean) => void
  selectedItems: User[]
  onClear: () => void
  onRemove: (id: string) => void
  onAddFirstMatch: () => void
  showSelectedFooter?: boolean
}) {
  if (pending) {
    return (
      <div className='rounded-lg bg-surface-container-lowest px-3 py-4 font-body-sm text-foreground-muted-light'>
        {t('common.loading')}
      </div>
    )
  }
  const selectedSet = new Set(selectedIds)

  return (
    <div className='flex flex-col gap-2.5'>
      <div className='flex items-center gap-2'>
        <div className='relative flex-1'>
          <MaterialIcon
            name='person_search'
            size={16}
            className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('messages.searchUserPlaceholder')}
            className='h-8 rounded-lg border-border-light bg-surface-container-lowest pr-3 pl-8 shadow-none focus-visible:ring-2 focus-visible:ring-secondary/20'
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onAddFirstMatch()
              }
            }}
          />
        </div>
        <button
          type='button'
          onClick={onAddFirstMatch}
          className='flex h-8 items-center gap-1 rounded-lg bg-secondary px-2.5 font-label-sm text-on-secondary shadow-xs transition-colors hover:bg-secondary-container'
        >
          <MaterialIcon name='add' size={15} />
          {t('messages.addUserDirected')}
        </button>
      </div>

      {selectedItems.length ? (
        <div className='flex flex-wrap items-center gap-1.5 rounded-lg border border-border-light/60 bg-surface-container-lowest p-2'>
          {selectedItems.map((user) => (
            <div
              key={user.id}
              className='inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border-light bg-surface-subtle-light px-2.5 py-1 text-on-surface'
            >
              <UserIdentity
                size='sm'
                user={toUserIdentity(user)}
                className='min-w-0'
              />
              <button
                type='button'
                className='ml-1 shrink-0 text-foreground-muted-light hover:text-status-destructive'
                onClick={() => onRemove(user.id)}
              >
                <MaterialIcon name='close' size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div className='max-h-[min(52vh,420px)] space-y-1 overflow-y-auto rounded-lg border border-border-light/60 bg-surface-container-lowest p-2'>
        {items.length === 0 ? (
          <EmptyPanel dense title={t('messages.emptyRecipients')} />
        ) : (
          items.map((user) => {
            const checked = selectedSet.has(user.id)
            return (
              <label
                key={user.id}
                className={cn(
                  'flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 transition-colors',
                  checked
                    ? 'bg-secondary-fixed/20'
                    : 'hover:bg-surface-subtle-light'
                )}
              >
                <span className='flex min-w-0 items-center gap-2.5'>
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(value) =>
                      onToggle(user.id, value === true)
                    }
                  />
                  <UserIdentity
                    size='md'
                    user={toUserIdentity(user)}
                    className='min-w-0'
                  />
                </span>
              </label>
            )
          })
        )}
      </div>

      {showSelectedFooter ? (
        <div className='flex justify-end'>
          <button
            type='button'
            onClick={onClear}
            className='font-label-sm text-foreground-muted-light hover:text-status-destructive'
          >
            {t('messages.clearSelection')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

const composeFieldControlClass =
  'h-9 rounded-lg border-transparent bg-surface-subtle-light shadow-none outline-none focus-visible:border-transparent focus-visible:bg-surface-container-lowest focus-visible:ring-2 focus-visible:ring-secondary/30'

function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className='flex flex-col gap-2'>
      <span className='font-label-sm font-body-md-medium text-foreground-light'>
        {label}
      </span>
      {children}
    </label>
  )
}

function parseExcelSheet(buffer: ArrayBuffer): {
  columns: string[]
  rows: string[][]
} {
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return { columns: ['列 1'], rows: [] }
  const sheet = workbook.Sheets[sheetName]
  const matrix = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(
    sheet,
    { header: 1, defval: '', raw: false }
  ) as (string | number | boolean | null)[][]
  const normalized = matrix
    .map((row) =>
      row.map((cell) => (cell == null ? '' : String(cell).trim()))
    )
    .filter((row) => row.some((cell) => cell.length > 0))
  if (!normalized.length) return { columns: ['列 1'], rows: [] }
  const header = normalized[0]!.map((cell, index) => cell || `列 ${index + 1}`)
  const width = Math.max(1, header.length)
  const body = normalized.slice(1).map((row) => {
    const copy = [...row]
    while (copy.length < width) copy.push('')
    return copy.slice(0, width)
  })
  return { columns: header.slice(0, width), rows: body }
}

function TableVisualEditor({
  t,
  columns,
  rows,
  onChange,
}: {
  t: (key: string, options?: Record<string, unknown>) => string
  columns: string[]
  rows: string[][]
  onChange: (patch: Partial<ContentElement>) => void
}) {
  const excelInputRef = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  const colCount = Math.max(1, columns.length)

  function syncRows(nextColumns: string[], nextRows: string[][]) {
    const width = Math.max(1, nextColumns.length)
    onChange({
      columns: nextColumns,
      rows: nextRows.map((row) => {
        const copy = [...row]
        while (copy.length < width) copy.push('')
        return copy.slice(0, width)
      }),
    })
  }

  function updateColumn(index: number, value: string) {
    const next = columns.map((col, colIndex) =>
      colIndex === index ? value : col
    )
    syncRows(next, rows)
  }

  function addColumn() {
    const next = [
      ...columns,
      t('messages.tableColDefault', { index: columns.length + 1 }),
    ]
    syncRows(
      next,
      rows.map((row) => [...row, ''])
    )
  }

  function removeColumn(index: number) {
    if (columns.length <= 1) return
    const next = columns.filter((_, colIndex) => colIndex !== index)
    syncRows(
      next,
      rows.map((row) => row.filter((_, colIndex) => colIndex !== index))
    )
  }

  function updateCell(rowIndex: number, colIndex: number, value: string) {
    const next = rows.map((row, index) => {
      if (index !== rowIndex) return row
      const copy = [...row]
      while (copy.length < colCount) copy.push('')
      copy[colIndex] = value
      return copy
    })
    syncRows(columns, next)
  }

  function addRow() {
    syncRows(columns, [...rows, Array.from({ length: colCount }, () => '')])
  }

  function removeRow(index: number) {
    syncRows(
      columns,
      rows.filter((_, rowIndex) => rowIndex !== index)
    )
  }

  async function onImportExcel(fileList: FileList | null) {
    const file = fileList?.[0]
    if (!file) return
    setImporting(true)
    try {
      const buffer = await file.arrayBuffer()
      const parsed = parseExcelSheet(buffer)
      if (!parsed.columns.length) {
        toast.error(t('messages.excelEmpty'))
        return
      }
      syncRows(parsed.columns, parsed.rows)
      toast.success(
        t('messages.excelImported', {
          cols: parsed.columns.length,
          rows: parsed.rows.length,
        })
      )
    } catch {
      toast.error(t('messages.excelFailed'))
    } finally {
      setImporting(false)
      if (excelInputRef.current) excelInputRef.current.value = ''
    }
  }

  return (
    <div className='flex flex-col gap-3'>
      <div className='flex flex-wrap items-center gap-2'>
        <Button
          variant='secondary'
          className='h-8 flex-1'
          isLoading={importing}
          onClick={() => excelInputRef.current?.click()}
        >
          <MaterialIcon name='upload_file' size={16} />
          {t('messages.importExcel')}
        </Button>
        <input
          ref={excelInputRef}
          type='file'
          accept='.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv'
          className='hidden'
          onChange={(event) => void onImportExcel(event.target.files)}
        />
      </div>
      <p className='font-label-sm text-foreground-muted-light'>
        {t('messages.excelHint')}
      </p>

      <div className='flex items-center justify-between gap-2'>
        <span className='font-label-sm text-on-surface'>
          {t('messages.tableColumns')}
        </span>
        <Button variant='secondary' className='h-7 px-2' onClick={addColumn}>
          + {t('messages.addTableCol')}
        </Button>
      </div>
      <div className='flex flex-col gap-2'>
        {columns.map((column, index) => (
          <div key={`col-${index}`} className='flex items-center gap-1.5'>
            <span className='w-6 shrink-0 text-center font-code-sm text-foreground-muted-light'>
              {index + 1}
            </span>
            <Input
              className={composeFieldControlClass}
              value={column}
              placeholder={t('messages.tableColPlaceholder')}
              onChange={(event) => updateColumn(index, event.target.value)}
            />
            <button
              type='button'
              disabled={columns.length <= 1}
              title={t('common.delete')}
              onClick={() => removeColumn(index)}
              className='inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-foreground-muted-light hover:bg-status-destructive-bg-light hover:text-status-destructive disabled:opacity-40'
            >
              <MaterialIcon name='close' size={16} />
            </button>
          </div>
        ))}
      </div>

      <div className='flex items-center justify-between gap-2'>
        <span className='font-label-sm text-on-surface'>
          {t('messages.tableRows')} · {rows.length}
        </span>
        <Button variant='secondary' className='h-7 px-2' onClick={addRow}>
          + {t('messages.addTableRow')}
        </Button>
      </div>

      {rows.length === 0 ? (
        <div className='rounded-lg border border-dashed border-border-light px-3 py-4 text-center font-label-sm text-foreground-muted-light'>
          {t('messages.emptyTableRows')}
        </div>
      ) : (
        <div className='flex flex-col gap-3'>
          {rows.map((row, rowIndex) => (
            <div
              key={`row-block-${rowIndex}`}
              className='flex flex-col gap-2.5 rounded-lg border border-border-light/70 bg-surface-subtle-light/60 p-3'
            >
              <div className='flex items-center justify-between gap-2'>
                <span className='font-label-sm font-medium text-on-surface'>
                  {t('messages.tableRowBlock', { index: rowIndex + 1 })}
                </span>
                <button
                  type='button'
                  title={t('common.delete')}
                  onClick={() => removeRow(rowIndex)}
                  className='inline-flex h-7 w-7 items-center justify-center rounded-md text-foreground-muted-light hover:bg-status-destructive-bg-light hover:text-status-destructive'
                >
                  <MaterialIcon name='delete' size={16} />
                </button>
              </div>
              {Array.from({ length: colCount }, (_, colIndex) => (
                <div
                  key={`field-${rowIndex}-${colIndex}`}
                  className='flex flex-col gap-1'
                >
                  <span className='font-label-sm text-foreground-muted-light'>
                    {columns[colIndex] ||
                      t('messages.tableColPlaceholder')}
                  </span>
                  <Textarea
                    rows={2}
                    className='min-h-[56px] resize-y'
                    value={row[colIndex] ?? ''}
                    placeholder={t('messages.tableCellPlaceholder')}
                    onChange={(event) =>
                      updateCell(rowIndex, colIndex, event.target.value)
                    }
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function IconBtn({
  name,
  title,
  onClick,
  danger,
}: {
  name: string
  title?: string
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      type='button'
      title={title}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
      className={cn(
        'rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light',
        danger && 'hover:bg-status-destructive-bg-light hover:text-status-destructive'
      )}
    >
      <MaterialIcon name={name} size={18} />
    </button>
  )
}
