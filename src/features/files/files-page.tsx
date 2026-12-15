import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Department } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuthority } from '@/api/authority'
import { filesApi, type FileDirectory, type FileMetadata } from '@/api/files'
import { departmentsApi, rolesApi, usersApi } from '@/api/system'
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
import { AppPagination } from '@/components/business/app-pagination'
import { DepartmentMultiPicker } from '@/components/business/department-multi-picker'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { Forbidden, PageStatus } from '@/components/business/page-state'
import { RefreshButton } from '@/components/business/refresh-button'
import {
  ScrollTable,
  StickyActionTd,
  StickyActionTh,
  StickySelectTd,
  StickySelectTh,
  TableTd,
  TableTh,
} from '@/components/business/scroll-table'
import { SurfaceCard } from '@/components/business/surface-card'
import { FileCreateDirectoryDialog } from '@/features/files/file-create-directory-dialog'
import { FileDeleteDialog } from '@/features/files/file-delete-dialog'
import { FileDeleteDirectoryDialog } from '@/features/files/file-delete-directory-dialog'
import { FileDirectoryTree } from '@/features/files/file-directory-tree'
import { FileEditDirectoryDialog } from '@/features/files/file-edit-directory-dialog'
import { FilePolicyScopePicker } from '@/features/files/file-policy-scope-picker'
import { FilePreviewDialog } from '@/features/files/file-preview-dialog'
import { canPreviewFilename } from '@/features/files/file-preview-kind'
import { FileUploadDialog } from '@/features/files/file-upload-dialog'

type Level = DemoFile['level']
type LevelFilter = 'all' | Level
type ExtFilter = 'all' | DemoFile['ext']

type Policy = {
  level: Level
  watermark: boolean
  /** L3 指定部门 ID */
  departmentIds: string[]
  /** L4 指定角色 ID */
  roleIds: string[]
}

/** 密级序：数值越大越严格。 */
function levelRank(level: string): number {
  switch (level) {
    case 'L1':
      return 1
    case 'L2':
      return 2
    case 'L3':
      return 3
    case 'L4':
      return 4
    default:
      return 2
  }
}

type ScopeOption = { id: string; name: string }

/** 列表行：DemoFile + 后端策略与 bizType。 */
type FileRow = DemoFile & {
  bizType?: string | null
  policy: Policy
}

const LEVELS: { id: LevelFilter; label: string }[] = [
  { id: 'all', label: '全部层级' },
  { id: 'L1', label: '公开阅读 (L1)' },
  { id: 'L2', label: '全员可见 (L2)' },
  { id: 'L3', label: '部门限定 (L3)' },
  { id: 'L4', label: '高密角色 (L4)' },
]

function formatBytes(value?: number | null) {
  if (value == null || Number.isNaN(value)) return '—'
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 * 1024 * 1024)
    return `${(value / (1024 * 1024)).toFixed(1)} MB`
  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function extOf(name: string, contentType?: string | null): DemoFile['ext'] {
  const lower = name.toLowerCase()
  if (lower.endsWith('.pdf') || contentType?.includes('pdf')) return 'pdf'
  if (
    lower.endsWith('.docx') ||
    lower.endsWith('.doc') ||
    contentType?.includes('word')
  ) {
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

function normalizeLevel(value?: string | null): Level {
  const upper = (value || 'L2').toUpperCase()
  // 历史 L5 数据按 L4 展示与编辑
  if (upper === 'L5') return 'L4'
  if (upper === 'L1' || upper === 'L2' || upper === 'L3' || upper === 'L4') {
    return upper
  }
  return 'L2'
}

function toIdList(raw?: Array<string | number> | null): string[] {
  if (!raw?.length) return []
  return raw.map((item) => String(item)).filter(Boolean)
}

function policyFromMeta(item: FileMetadata): Policy {
  const level = normalizeLevel(item.accessLevel)
  return {
    level,
    watermark: Boolean(item.watermarkEnabled),
    departmentIds: toIdList(item.allowedDepartmentIds),
    roleIds: toIdList(item.allowedRoleIds),
  }
}

/** 文件编码缩短展示，用作策略面板「哈希指纹」。 */
function shortFileCode(code?: string | null) {
  const clean = (code || '').trim()
  if (!clean) return '—'
  if (clean.length <= 12) return clean
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`
}

/** 上传人展示名：优先通讯录昵称，否则 UID。 */
function uploaderLabel(
  uploaderUserId?: string | number | null,
  nameById?: Map<string, string>
) {
  if (uploaderUserId == null || uploaderUserId === '') return '—'
  const id = String(uploaderUserId)
  return nameById?.get(id) || `UID ${id}`
}

function toFileRow(
  item: FileMetadata,
  locale: string,
  nameById?: Map<string, string>
): FileRow {
  const policy = policyFromMeta(item)
  const creator = uploaderLabel(item.uploaderUserId, nameById)
  return {
    id: String(item.id),
    name: item.originalFilename,
    ext: extOf(item.originalFilename, item.contentType),
    path: item.bizType ? `/${item.bizType}/` : '/document/',
    size: formatBytes(item.sizeBytes),
    updated: formatDateTime(item.createTime ?? undefined, locale) || '—',
    level: policy.level,
    hint: item.bizType || item.providerId,
    levelLabel: undefined,
    owner: creator,
    creator,
    hash: shortFileCode(item.fileCode),
    bizType: item.bizType,
    policy,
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
]

const DEFENSES: {
  key: 'watermark'
  title: string
  hint: string
}[] = [
  {
    key: 'watermark',
    title: '防截屏与全屏动态明暗水印',
    hint: '覆盖当前浏览人工号、姓名、客户端 IP 及毫秒级时间戳',
  },
]

/** 密级默认策略：L4 默认开水印。 */
function defaultPolicy(level: Level): Policy {
  return {
    level,
    watermark: level === 'L4',
    departmentIds: [],
    roleIds: [],
  }
}

function chipClass(_id: LevelFilter, active: boolean) {
  if (active) return 'bg-primary text-on-primary shadow-xs'
  return 'bg-surface-subtle-light text-on-surface-variant hover:bg-surface-container-low'
}

function glyphOf(file: DemoFile) {
  const base = EXT_ICON[file.ext]
  return { icon: file.glyph ?? base.icon, className: base.className }
}

/** 与后端 FilePermissions 对齐的前端权限码（各操作独立）。 */
const FILE_PERM = {
  read: 'file:read',
  upload: 'file:upload',
  download: 'file:download',
  preview: 'file:preview',
  delete: 'file:delete',
  policyUpdate: 'file:policy:update',
  directoryCreate: 'file:directory:create',
  directoryUpdate: 'file:directory:update',
  directoryDelete: 'file:directory:delete',
} as const

export function FilesPage() {
  const { t, i18n } = useTranslation()
  const { can, canOpen, isPending: authPending } = useAuthority()
  const queryClient = useQueryClient()
  const locale = i18n.language === 'en' ? 'en' : 'zh-CN'
  const allowed = canOpen('/files')
  const canUpload = can(FILE_PERM.upload)
  const canDownload = can(FILE_PERM.download)
  const canPreview = can(FILE_PERM.preview)
  const canDelete = can(FILE_PERM.delete)
  const canPolicyUpdate = can(FILE_PERM.policyUpdate)
  const canDirectoryCreate = can(FILE_PERM.directoryCreate)
  const canDirectoryUpdate = can(FILE_PERM.directoryUpdate)
  const canDirectoryDelete = can(FILE_PERM.directoryDelete)
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [level, setLevel] = useState<LevelFilter>('all')
  const [ext, setExt] = useState<ExtFilter>('all')
  const [bizType, setBizType] = useState<string | null>(null)
  const [keyword, setKeyword] = useState('')
  const [draftKeyword, setDraftKeyword] = useState('')
  const [selectedId, setSelectedId] = useState<string>()
  const [policyOpen, setPolicyOpen] = useState(true)
  const [checked, setChecked] = useState<string[]>([])
  const [draft, setDraft] = useState<Policy>(() => defaultPolicy('L2'))
  const [refreshSpin, setRefreshSpin] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [createFolderOpen, setCreateFolderOpen] = useState(false)
  const [editFolderTarget, setEditFolderTarget] = useState<FileDirectory>()
  const [selectedDirectoryId, setSelectedDirectoryId] = useState<string | null>(
    null
  )
  const [deleteFolderTarget, setDeleteFolderTarget] = useState<FileDirectory>()
  const [deleteTarget, setDeleteTarget] = useState<FileRow>()
  const [previewTarget, setPreviewTarget] = useState<FileRow>()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const directoriesQuery = useQuery({
    queryKey: ['files', 'directories'],
    queryFn: () => filesApi.directories(),
    staleTime: 30_000,
  })

  /** 解析上传人昵称；无用户列表权限时回退 UID。 */
  const uploadersQuery = useQuery({
    queryKey: ['users', 'file-uploader-labels'],
    queryFn: () => usersApi.list(),
    staleTime: 60_000,
    retry: false,
  })
  const uploaderNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const user of uploadersQuery.data ?? []) {
      const label = user.name || user.username || user.code
      if (label) map.set(String(user.id), label)
    }
    return map
  }, [uploadersQuery.data])

  const listQuery = useQuery({
    queryKey: [
      'files',
      page,
      pageSize,
      keyword,
      bizType ?? undefined,
      ext === 'all' ? undefined : ext,
    ],
    queryFn: () =>
      filesApi.page({
        current: page,
        size: pageSize,
        keyword: keyword || undefined,
        bizType: bizType || undefined,
        contentType: ext === 'all' ? undefined : ext,
      }),
  })

  /** 目录树「全部文件」节点使用的未筛选总数。 */
  const totalAllQuery = useQuery({
    queryKey: ['files', 'count-all'],
    queryFn: () => filesApi.page({ current: 1, size: 1 }),
    staleTime: 30_000,
  })

  const files = useMemo(
    () =>
      (listQuery.data?.records ?? []).map((item) =>
        toFileRow(item, locale, uploaderNameById)
      ),
    [listQuery.data?.records, locale, uploaderNameById]
  )
  const totalRecords = Number(listQuery.data?.total ?? files.length)
  const totalAll = Number(totalAllQuery.data?.total ?? totalRecords)

  const deleteFolderMutation = useMutation({
    mutationFn: (id: string) => filesApi.removeDirectory(id),
    onSuccess: async (_, id) => {
      toast.success(t('files.deleteFolderSuccess'))
      if (selectedDirectoryId === id) {
        setSelectedDirectoryId(null)
        setBizType(null)
        setPage(1)
      }
      setDeleteFolderTarget(undefined)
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
      setDeleteTarget(undefined)
      await queryClient.invalidateQueries({ queryKey: ['files'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const visible = useMemo(() => {
    return files.filter((file) => {
      const current = file.policy.level
      if (level !== 'all' && current !== level) return false
      return true
    })
  }, [files, level])

  const selected = files.find((file) => file.id === selectedId) ?? visible[0]
  const allChecked =
    visible.length > 0 && visible.every((file) => checked.includes(file.id))

  async function refreshAll() {
    setRefreshSpin(true)
    await Promise.all([
      listQuery.refetch(),
      queryClient.invalidateQueries({ queryKey: ['files', 'biz-type-stats'] }),
      queryClient.invalidateQueries({ queryKey: ['files', 'count-all'] }),
    ])
    window.setTimeout(() => setRefreshSpin(false), 400)
  }

  function selectBizType(next: string | null, directoryId?: string | null) {
    setBizType(next)
    setSelectedDirectoryId(directoryId ?? null)
    setPage(1)
  }

  function levelOf(file: FileRow) {
    return file.policy.level
  }

  function badgeOf(file: FileRow) {
    const current = levelOf(file)
    const badge = LEVEL_BADGE[current]
    return { ...badge, label: badge.label }
  }

  function savedPolicy(file: FileRow) {
    return file.policy
  }

  function selectFile(file: FileRow) {
    if (!canPolicyUpdate) {
      toast.error(t('common.forbidden'))
      return
    }
    const directory = (directoriesQuery.data ?? []).find(
      (item) => item.dirCode === file.bizType
    )
    const floor = normalizeLevel(
      directory?.effectiveLevel || directory?.accessLevel || 'L2'
    )
    setSelectedId(file.id)
    setDraft({
      ...file.policy,
      // 历史低于目录下限的密级，打开时抬到目录有效密级
      level:
        levelRank(file.policy.level) < levelRank(floor)
          ? floor
          : file.policy.level,
    })
    setPolicyOpen(true)
  }

  /** 仅打开可预览格式；压缩包等提示不可预览。内容流走下载接口，需 preview 权限。 */
  function openPreview(file: FileRow) {
    if (!canPreview) {
      toast.error(t('common.forbidden'))
      return
    }
    if (!canPreviewFilename(file.name)) {
      toast.message(t('files.previewUnsupportedHint'))
      return
    }
    setPreviewTarget(file)
  }

  function closePolicy() {
    if (selected) setDraft(savedPolicy(selected))
    setPolicyOpen(false)
  }

  function restoreParentPolicy(file: FileRow) {
    const directory = (directoriesQuery.data ?? []).find(
      (item) => item.dirCode === file.bizType
    )
    const level = normalizeLevel(
      directory?.effectiveLevel || directory?.accessLevel || 'L2'
    )
    const baseline = defaultPolicy(level)
    setDraft({
      level,
      watermark:
        directory != null
          ? Boolean(directory.inheritWatermark)
          : baseline.watermark,
      departmentIds: [],
      roleIds: [],
    })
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
    const current = file.policy.level
    return current === 'L3' || current === 'L4'
  }).length

  const departmentsQuery = useQuery({
    queryKey: ['departments', 'file-policy'],
    queryFn: () => departmentsApi.list(),
    staleTime: 60_000,
  })
  const rolesQuery = useQuery({
    queryKey: ['roles', 'file-policy'],
    queryFn: () => rolesApi.list(),
    staleTime: 60_000,
  })

  const savePolicyMutation = useMutation({
    mutationFn: (payload: {
      id: string
      policy: Policy
      bizType?: string | null
    }) => {
      if (
        payload.policy.level === 'L3' &&
        payload.policy.departmentIds.length === 0
      ) {
        throw new Error(t('files.policyDeptRequired'))
      }
      if (
        payload.policy.level === 'L4' &&
        payload.policy.roleIds.length === 0
      ) {
        throw new Error(t('files.policyRoleRequired'))
      }
      const directory = (directoriesQuery.data ?? []).find(
        (item) => item.dirCode === payload.bizType
      )
      const floor = normalizeLevel(
        directory?.effectiveLevel || directory?.accessLevel || 'L2'
      )
      if (levelRank(payload.policy.level) < levelRank(floor)) {
        throw new Error(t('files.policyLevelBelowDirectory', { level: floor }))
      }
      return filesApi.updatePolicy(payload.id, {
        accessLevel: payload.policy.level,
        watermarkEnabled: payload.policy.watermark,
        lockCopy: false,
        siemAudit: false,
        allowedDepartmentIds:
          payload.policy.level === 'L3' ? payload.policy.departmentIds : [],
        allowedRoleIds:
          payload.policy.level === 'L4' ? payload.policy.roleIds : [],
      })
    },
    onSuccess: async () => {
      toast.success(t('files.policySaved'))
      await queryClient.invalidateQueries({ queryKey: ['files'] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const selectedDirectory = (directoriesQuery.data ?? []).find(
    (item) => String(item.id) === String(selectedDirectoryId)
  )
  const canEditSelectedDirectory = Boolean(
    selectedDirectory && !selectedDirectory.systemBuiltin && canDirectoryUpdate
  )
  const canDeleteSelectedDirectory = Boolean(
    selectedDirectory && !selectedDirectory.systemBuiltin && canDirectoryDelete
  )

  if (authPending) return <PageStatus loading />
  if (!allowed) return <Forbidden />

  return (
    <div className='flex flex-col gap-space-lg'>
      <PageHeader
        title={t('files.title')}
        description={t('files.subtitle')}
        actions={
          <>
            {canDirectoryCreate ? (
              <Button
                variant='outline'
                onClick={() => setCreateFolderOpen(true)}
                className='h-auto gap-space-xs rounded-lg border-border-light bg-surface-light px-3.5 py-2 font-body-md-medium text-on-surface shadow-sm hover:bg-surface-subtle-light'
              >
                <MaterialIcon
                  name='create_new_folder'
                  size={18}
                  className='text-foreground-muted-light'
                />
                {t('files.newFolder')}
              </Button>
            ) : null}
            {canEditSelectedDirectory ? (
              <Button
                variant='outline'
                onClick={() => setEditFolderTarget(selectedDirectory)}
                className='h-auto gap-space-xs rounded-lg border-border-light bg-surface-light px-3.5 py-2 font-body-md-medium text-on-surface shadow-sm hover:bg-surface-subtle-light'
              >
                <MaterialIcon
                  name='edit'
                  size={18}
                  className='text-foreground-muted-light'
                />
                {t('files.editFolder')}
              </Button>
            ) : null}
            {canDeleteSelectedDirectory ? (
              <Button
                variant='outline'
                onClick={() => setDeleteFolderTarget(selectedDirectory)}
                className='h-auto gap-space-xs rounded-lg border-red-500/40 bg-transparent px-3.5 py-2 font-body-md-medium text-red-600 shadow-sm hover:bg-red-500/15 hover:text-red-700 dark:border-red-400/40 dark:text-red-300 dark:hover:bg-red-500/20 dark:hover:text-red-200'
              >
                <MaterialIcon name='delete' size={18} />
                {t('files.deleteFolderTitle')}
              </Button>
            ) : null}
            {canUpload ? (
              <Button
                onClick={() => setUploadOpen(true)}
                className='h-auto gap-space-xs rounded-lg bg-secondary px-4 py-2 font-body-md-medium text-on-secondary shadow-sm hover:bg-secondary/90'
              >
                <MaterialIcon name='cloud_upload' size={18} />
                {t('files.upload')}
              </Button>
            ) : null}
          </>
        }
      />

      <FileUploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => {
          void queryClient.invalidateQueries({ queryKey: ['files'] })
        }}
      />

      {createFolderOpen ? (
        <FileCreateDirectoryDialog
          open
          directories={directoriesQuery.data ?? []}
          defaultParentId={selectedDirectoryId}
          onClose={() => setCreateFolderOpen(false)}
          onCreated={(created) => {
            void queryClient.invalidateQueries({ queryKey: ['files'] })
            setBizType(created.dirCode)
            setSelectedDirectoryId(String(created.id))
            setPage(1)
          }}
        />
      ) : null}

      {editFolderTarget ? (
        <FileEditDirectoryDialog
          key={editFolderTarget.id}
          open
          directory={editFolderTarget}
          directories={directoriesQuery.data ?? []}
          onClose={() => setEditFolderTarget(undefined)}
          onUpdated={(updated) => {
            void queryClient.invalidateQueries({ queryKey: ['files'] })
            setBizType(updated.dirCode)
            setSelectedDirectoryId(String(updated.id))
          }}
        />
      ) : null}

      {deleteFolderTarget ? (
        <FileDeleteDirectoryDialog
          key={JSON.stringify([
            deleteFolderTarget.id,
            deleteFolderTarget.dirName,
          ])}
          directory={deleteFolderTarget}
          directories={directoriesQuery.data ?? []}
          pending={deleteFolderMutation.isPending}
          onClose={() => {
            if (!deleteFolderMutation.isPending)
              setDeleteFolderTarget(undefined)
          }}
          onConfirm={() =>
            deleteFolderMutation.mutate(String(deleteFolderTarget.id))
          }
        />
      ) : null}

      {deleteTarget ? (
        <FileDeleteDialog
          file={deleteTarget}
          level={levelOf(deleteTarget)}
          pending={deleteMutation.isPending}
          onClose={() => {
            if (!deleteMutation.isPending) setDeleteTarget(undefined)
          }}
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        />
      ) : null}

      {previewTarget ? (
        <FilePreviewDialog
          file={previewTarget}
          level={levelOf(previewTarget)}
          policy={savedPolicy(previewTarget)}
          onClose={() => setPreviewTarget(undefined)}
        />
      ) : null}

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
              <span className='font-medium'>
                {t('files.auditsUnavailable')}
              </span>
            </p>
          </div>
        </SurfaceCard>
      </div>

      <SurfaceCard className='flex flex-col gap-space-md border border-border-light/80 p-space-md'>
        <div className='flex flex-col items-stretch justify-between gap-space-md lg:flex-row lg:items-center'>
          <div className='flex flex-1 flex-wrap items-center gap-space-sm'>
            <div className='relative max-w-md min-w-55 flex-1'>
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
                  setPage(1)
                  setKeyword(draftKeyword.trim())
                }}
                placeholder={t('files.search')}
                className='h-9 w-full rounded-lg border border-input bg-transparent pr-14 pl-9 font-body-sm text-on-surface outline-none placeholder:text-foreground-muted-light focus:border-brand focus:ring-2 focus:ring-brand/20'
              />
              <kbd className='absolute top-2 right-2.5 rounded border border-border-light bg-surface-container-lowest px-1.5 py-0.5 font-code-sm text-[10px] text-foreground-muted-light'>
                ⌘K
              </kbd>
            </div>
            <Select
              value={ext}
              onValueChange={(value) => {
                setPage(1)
                setExt(value as ExtFilter)
              }}
            >
              <SelectTrigger className='h-9 w-auto border-input bg-transparent font-body-sm shadow-none'>
                <span className='text-foreground-muted-light'>
                  {t('files.type')}:
                </span>
                <SelectValue />
              </SelectTrigger>
              <SelectContent position='popper'>
                <SelectGroup>
                  {EXT_OPTIONS.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.id === 'all'
                        ? t('files.allFormats')
                        : option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <div className='inline-flex h-9 max-w-70 items-center gap-1.5 rounded-lg border border-border-light bg-surface-container-lowest px-3 font-body-sm text-on-surface'>
              <MaterialIcon
                name='account_tree'
                size={16}
                className='text-foreground-muted-light'
              />
              <span className='truncate'>
                {bizType ? `/${bizType}` : t('files.root')}
              </span>
            </div>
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
              spinning={refreshSpin || listQuery.isFetching}
              onClick={() => {
                void refreshAll().then(() =>
                  toast.success(t('files.refreshed'))
                )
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
                : files.filter((file) => file.policy.level === item.id).length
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

      {/* 目录树 + 列表 + 策略面板 */}
      <div className='flex flex-col items-start gap-space-lg xl:flex-row'>
        <FileDirectoryTree
          selectedBizType={bizType}
          totalCount={totalAll}
          onSelect={selectBizType}
          onCreateFolder={
            canDirectoryCreate ? () => setCreateFolderOpen(true) : undefined
          }
          onEditFolder={
            canDirectoryUpdate
              ? (directory) => {
                  if (directory.systemBuiltin) {
                    toast.error(t('files.editFolderSystemProtected'))
                    return
                  }
                  setEditFolderTarget(directory)
                }
              : undefined
          }
          onDeleteFolder={
            canDirectoryDelete
              ? (directory) => {
                  if (directory.systemBuiltin) {
                    toast.error(t('files.deleteFolderSystemProtected'))
                    return
                  }
                  setDeleteFolderTarget(directory)
                }
              : undefined
          }
        />
        <SurfaceCard className='w-full min-w-0 flex-1 overflow-hidden border border-border-light/80'>
          {view === 'list' ? (
            <ScrollTable
              minWidth={860}
              loading={listQuery.isPending}
              className='rounded-none border-0'
            >
              <thead>
                <tr>
                  <StickySelectTh className='w-10'>
                    <Checkbox
                      checked={allChecked}
                      disabled={listQuery.isPending}
                      onCheckedChange={() => toggleAll()}
                      aria-label={t('common.all')}
                    />
                  </StickySelectTh>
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
                {!listQuery.isPending && visible.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyPanel
                        icon='folder_off'
                        title={t('common.empty')}
                        description={t('files.emptyFiles')}
                      />
                    </td>
                  </tr>
                ) : null}
                {!listQuery.isPending
                  ? visible.map((file) => {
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
                        <StickySelectTd>
                          <Checkbox
                            checked={checked.includes(file.id)}
                            onClick={(event) => event.stopPropagation()}
                            onCheckedChange={() => toggleCheck(file.id)}
                            aria-label={file.name}
                          />
                        </StickySelectTd>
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
                              <button
                                type='button'
                                title={
                                  canPreviewFilename(file.name)
                                    ? t('files.preview')
                                    : t('files.previewUnsupportedTitle')
                                }
                                onClick={(event) => {
                                  event.stopPropagation()
                                  openPreview(file)
                                }}
                                className={cn(
                                  'block w-full truncate text-left font-body-md-medium',
                                  canPreviewFilename(file.name)
                                    ? 'text-on-surface hover:text-secondary'
                                    : 'text-on-surface'
                                )}
                              >
                                {file.name}
                              </button>
                              <span className='flex items-center gap-1 truncate font-label-sm text-foreground-muted-light'>
                                {file.alert ? (
                                  <span className='size-1.5 shrink-0 rounded-full bg-status-destructive' />
                                ) : null}
                                {file.hint}
                              </span>
                            </span>
                          </div>
                        </TableTd>
                        <TableTd className='hidden max-w-40 truncate font-code-sm text-foreground-muted-light md:table-cell'>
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
                            {canPolicyUpdate ? (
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
                            ) : null}
                            {canPreview ? (
                              <button
                                type='button'
                                title={
                                  canPreviewFilename(file.name)
                                    ? t('files.preview')
                                    : t('files.previewUnsupportedTitle')
                                }
                                disabled={!canPreviewFilename(file.name)}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  openPreview(file)
                                }}
                                className='rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface disabled:cursor-not-allowed disabled:opacity-40'
                              >
                                <MaterialIcon name='visibility' size={18} />
                              </button>
                            ) : null}
                            {canDownload ? (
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
                            ) : null}
                            {canDelete ? (
                              <button
                                type='button'
                                title={t('common.delete')}
                                disabled={deleteMutation.isPending}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setDeleteTarget(file)
                                }}
                                className='rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                              >
                                <MaterialIcon name='delete' size={18} />
                              </button>
                            ) : null}
                          </div>
                        </StickyActionTd>
                      </tr>
                    )
                  })
                  : null}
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
                          {canPreview && canPreviewFilename(file.name) ? (
                            <span className='mt-2 inline-flex gap-1'>
                              <button
                                type='button'
                                title={t('files.preview')}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  openPreview(file)
                                }}
                                className='rounded p-1 text-foreground-muted-light hover:bg-surface-subtle-light hover:text-on-surface'
                              >
                                <MaterialIcon name='visibility' size={16} />
                              </button>
                            </span>
                          ) : null}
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
          <AppPagination
            page={page}
            pageSize={pageSize}
            total={totalRecords}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setPage(1)
            }}
            pageSizeOptions={[10, 20, 50, 100]}
            summary={
              <span className='flex flex-wrap items-center gap-space-sm'>
                <span>{t('files.assetCount', { count: totalRecords })}</span>
                <span className='font-medium text-secondary'>
                  {t('files.selectedCount', { count: checked.length })}
                </span>
              </span>
            }
          />
        </SurfaceCard>

        {policyOpen && selected && canPolicyUpdate ? (
          <PolicyPanel
            key={JSON.stringify([selected.id, selected.policy.level])}
            file={selected}
            draft={draft}
            pending={savePolicyMutation.isPending}
            minLevel={normalizeLevel(
              (directoriesQuery.data ?? []).find(
                (item) => item.dirCode === selected.bizType
              )?.effectiveLevel ||
                (directoriesQuery.data ?? []).find(
                  (item) => item.dirCode === selected.bizType
                )?.accessLevel ||
                'L2'
            )}
            departments={(departmentsQuery.data ?? []).filter(
              (item) => item.enabled !== false
            )}
            departmentsPending={departmentsQuery.isPending}
            roles={(rolesQuery.data ?? [])
              .filter((item) => item.enabled !== false)
              .map((item) => ({ id: String(item.id), name: item.name }))}
            onDraft={setDraft}
            onClose={closePolicy}
            onRestore={() => restoreParentPolicy(selected)}
            onSave={() =>
              savePolicyMutation.mutate({
                id: selected.id,
                policy: draft,
                bizType: selected.bizType,
              })
            }
          />
        ) : null}
      </div>
    </div>
  )
}

/**
 * 文件访问权限与安全策略。
 * L1–L4 与水印开关改 draft；密级不得低于所属目录有效密级。
 */
function absolutizePublicUrl(url: string) {
  const trimmed = url.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed
  }
  if (typeof window === 'undefined') return trimmed
  const origin = window.location.origin
  return trimmed.startsWith('/')
    ? `${origin}${trimmed}`
    : `${origin}/${trimmed}`
}

function PolicyPanel({
  file,
  draft,
  pending,
  minLevel,
  departments,
  departmentsPending,
  roles,
  onDraft,
  onClose,
  onRestore,
  onSave,
}: {
  file: FileRow
  draft: Policy
  pending: boolean
  /** 所属目录有效密级下限 */
  minLevel: Level
  departments: Department[]
  departmentsPending: boolean
  roles: ScopeOption[]
  onDraft: (value: Policy | ((current: Policy) => Policy)) => void
  onClose: () => void
  onRestore: () => void
  onSave: () => void
}) {
  const { t } = useTranslation()
  const glyph = glyphOf(file)
  const minRank = levelRank(minLevel)
  const savedIsL1 = file.policy.level === 'L1'
  const draftIsL1 = draft.level === 'L1'
  const [publicUrl, setPublicUrl] = useState('')

  const publicLinkMutation = useMutation({
    mutationFn: async () => {
      if (!savedIsL1) {
        throw new Error(t('files.publicLinkSaveFirst'))
      }
      const link = await filesApi.createPublicLink(file.id)
      return absolutizePublicUrl(link.publicUrl)
    },
    onSuccess: (url) => {
      setPublicUrl(url)
      toast.success(t('files.publicLinkReady'))
    },
    onError: (error: Error) => toast.error(error.message),
  })

  async function copyPublicLink(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      toast.success(t('files.publicLinkCopied'))
    } catch {
      toast.error(t('files.publicLinkCopyFailed'))
    }
  }

  function applyLevel(next: Level) {
    if (levelRank(next) < minRank) return
    const baseline = defaultPolicy(next)
    onDraft((current) => ({
      ...current,
      level: next,
      watermark: baseline.watermark,
    }))
  }

  function toggleRoleScope(id: string, checked: boolean) {
    onDraft((current) => {
      const list = current.roleIds
      return {
        ...current,
        roleIds: checked
          ? list.includes(id)
            ? list
            : [...list, id]
          : list.filter((item) => item !== id),
      }
    })
  }

  return (
    <SurfaceCard className='flex w-full shrink-0 flex-col overflow-hidden border border-border-light/90 shadow-md xl:sticky xl:top-20 xl:max-h-[calc(100vh-6.5rem)] xl:w-115'>
      <div className='flex items-start justify-between border-b border-border-light bg-surface-subtle-light/40 p-space-md'>
        <div>
          <div className='flex items-center gap-space-xs'>
            <span className='size-2 animate-pulse rounded-full bg-status-success' />
            <h2 className='font-headline-sm text-on-surface'>
              {t('files.policy')}
            </h2>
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
          <p className='font-label-sm text-foreground-muted-light'>
            {t('files.policyLevelFloorHint', { level: minLevel })}
          </p>
          <div className='flex flex-col gap-2'>
            {ACCESS_LEVELS.map((item) => {
              const active = draft.level === item.id
              const belowFloor = levelRank(item.id) < minRank
              return (
                <label
                  key={item.id}
                  className={cn(
                    'flex items-start gap-3 rounded-lg border p-3',
                    belowFloor
                      ? 'cursor-not-allowed border-border-light/60 opacity-50'
                      : 'cursor-pointer',
                    active
                      ? 'border-2 border-secondary bg-surface-container-low/60'
                      : !belowFloor &&
                          'border-border-light hover:bg-surface-subtle-light',
                    !active && belowFloor && 'border-border-light'
                  )}
                >
                  <input
                    type='radio'
                    name='file-access-level'
                    checked={active}
                    disabled={pending || belowFloor}
                    onChange={() => applyLevel(item.id)}
                    className='mt-1 accent-secondary'
                  />
                  <span className='min-w-0 flex-1'>
                    <span className='flex w-full items-center justify-between gap-2'>
                      <span className='flex min-w-0 flex-wrap items-center gap-2'>
                        <span
                          className={cn(
                            'font-body-md-medium',
                            active
                              ? 'font-semibold text-secondary'
                              : 'text-on-surface'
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
                    </span>
                    <span className='mt-0.5 block font-label-sm text-foreground-muted-light'>
                      {item.body}
                    </span>
                    {active && item.id === 'L1' ? (
                      <div
                        className='mt-2 space-y-2 rounded-lg border border-border-light/80 bg-surface-container-lowest p-2.5'
                        onClick={(event) => event.stopPropagation()}
                        onKeyDown={(event) => event.stopPropagation()}
                      >
                        <div className='flex items-center justify-between gap-2'>
                          <span className='font-label-sm font-medium text-on-surface'>
                            {t('files.publicLinkTitle')}
                          </span>
                          <MaterialIcon
                            name='link'
                            size={16}
                            className='text-secondary'
                          />
                        </div>
                        <p className='font-label-sm text-[11px] text-foreground-muted-light'>
                          {savedIsL1 && draftIsL1
                            ? t('files.publicLinkHint')
                            : t('files.publicLinkSaveFirst')}
                        </p>
                        {publicUrl ? (
                          <div className='flex items-center gap-1.5'>
                            <input
                              readOnly
                              value={publicUrl}
                              className='h-8 min-w-0 flex-1 rounded-md border border-input bg-transparent px-2 font-code-sm text-[11px] text-on-surface outline-none'
                            />
                            <Button
                              type='button'
                              variant='outline'
                              size='sm'
                              className='h-8 shrink-0 px-2.5'
                              disabled={pending}
                              onClick={() => void copyPublicLink(publicUrl)}
                            >
                              {t('files.publicLinkCopy')}
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            className='h-8 w-full'
                            disabled={
                              pending ||
                              !savedIsL1 ||
                              !draftIsL1 ||
                              publicLinkMutation.isPending
                            }
                            isLoading={publicLinkMutation.isPending}
                            onClick={() => publicLinkMutation.mutate()}
                          >
                            {publicLinkMutation.isPending
                              ? t('files.publicLinkLoading')
                              : t('files.publicLinkGenerate')}
                          </Button>
                        )}
                      </div>
                    ) : null}
                    {active && item.id === 'L3' ? (
                      <DepartmentMultiPicker
                        className='mt-2'
                        departments={departments}
                        selectedIds={draft.departmentIds}
                        pending={departmentsPending}
                        disabled={pending}
                        listClassName='max-h-[min(32vh,240px)]'
                        onChange={(ids) =>
                          onDraft((current) => ({
                            ...current,
                            departmentIds: ids,
                          }))
                        }
                      />
                    ) : null}
                    {active && item.id === 'L4' ? (
                      <FilePolicyScopePicker
                        className='mt-2'
                        label={t('files.policySelectRoles')}
                        options={roles}
                        selectedIds={draft.roleIds}
                        disabled={pending}
                        emptyHint={t('files.policyRoleEmpty')}
                        onToggle={toggleRoleScope}
                        onRemove={(id) => toggleRoleScope(id, false)}
                      />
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
                checked={draft.watermark}
                disabled={pending}
                onCheckedChange={(value) =>
                  onDraft((current) => ({ ...current, watermark: value }))
                }
              />
            </div>
          ))}
        </div>
      </div>

      <div className='flex items-center justify-between gap-space-sm border-t border-border-light bg-surface-container-lowest p-space-md'>
        <button
          type='button'
          disabled={pending}
          onClick={onRestore}
          className='font-body-sm text-foreground-muted-light underline-offset-4 hover:text-on-surface hover:underline disabled:opacity-50'
        >
          {t('files.restoreParent')}
        </button>
        <div className='flex items-center gap-space-sm'>
          <Button variant='outline' disabled={pending} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant='brand'
            disabled={pending}
            isLoading={pending}
            onClick={onSave}
          >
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
