import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { filesApi } from '@/api/files'
import { departmentsApi, profileApi, rolesApi } from '@/api/system'
import { cn } from '@/lib/utils'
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
import { DepartmentMultiPicker } from '@/components/business/department-multi-picker'
import { MaterialIcon } from '@/components/business/material-icon'
import { FilePolicyScopePicker } from '@/features/files/file-policy-scope-picker'

type AccessLevel = 'L1' | 'L2' | 'L3' | 'L4'

type QueueStatus = 'pending' | 'uploading' | 'ready' | 'error'

type QueueItem = {
  id: string
  file: File
  progress: number
  status: QueueStatus
  message?: string
}

/** 设计稿目录选项；value 同时作为 bizType 提交。 */
const DIRECTORY_OPTIONS = [
  {
    value: 'strategy-compliance',
    label: '/ 集团战略办 / 安全合规文档',
  },
  {
    value: 'rd-infra',
    label: '/ 研发中心 / 基础架构',
  },
  {
    value: 'hr-compensation',
    label: '/ 人力资源中心 / 薪酬评级',
  },
  {
    value: 'finance-audit',
    label: '/ 财务审计 / 凭证底稿',
  },
] as const

const ACCESS_OPTIONS: {
  id: AccessLevel
  titleKey: string
  hintKey: string
  span?: boolean
}[] = [
  {
    id: 'L1',
    titleKey: 'files.uploadLevelL1',
    hintKey: 'files.uploadLevelL1Hint',
  },
  {
    id: 'L2',
    titleKey: 'files.uploadLevelL2',
    hintKey: 'files.uploadLevelL2Hint',
  },
  {
    id: 'L3',
    titleKey: 'files.uploadLevelL3',
    hintKey: 'files.uploadLevelL3Hint',
  },
  {
    id: 'L4',
    titleKey: 'files.uploadLevelL4',
    hintKey: 'files.uploadLevelL4Hint',
  },
]

const MAX_BYTES = 500 * 1024 * 1024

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

function normalizeLevel(value?: string | null): AccessLevel {
  const upper = (value || 'L2').toUpperCase()
  if (upper === 'L5') return 'L4'
  if (upper === 'L1' || upper === 'L2' || upper === 'L3' || upper === 'L4') {
    return upper
  }
  return 'L2'
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 * 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function glyphOf(name: string) {
  const lower = name.toLowerCase()
  if (lower.endsWith('.pdf')) {
    return {
      icon: 'picture_as_pdf',
      className: 'bg-red-500/15 text-red-700 dark:text-red-300',
    }
  }
  if (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.webp')
  ) {
    return {
      icon: 'image',
      className: 'bg-primary/10 text-primary',
    }
  }
  if (lower.endsWith('.docx') || lower.endsWith('.doc')) {
    return {
      icon: 'description',
      className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    }
  }
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    return {
      icon: 'table_chart',
      className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    }
  }
  if (lower.endsWith('.zip')) {
    return {
      icon: 'folder_zip',
      className: 'bg-muted text-muted-foreground',
    }
  }
  return {
    icon: 'draft',
    className: 'bg-primary/10 text-primary',
  }
}

function nextId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

/**
 * 文件管理「上传文件」弹窗。
 * 视觉一比一对齐 Stitch 设计稿：拖拽区、队列进度、目标目录、L1–L4、防泄密勾选与审计页脚。
 * 实际上传走 /api/files；密级与勾选仅本地预设展示，不写入后端。
 */
export function FileUploadDialog({
  open,
  onClose,
  onUploaded,
}: {
  open: boolean
  onClose: () => void
  onUploaded: () => void
}) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [directory, setDirectory] = useState<string>(DIRECTORY_OPTIONS[0].value)
  const [requestedLevel, setLevel] = useState<AccessLevel>('L3')
  const [watermark, setWatermark] = useState(true)
  const [virusScan, setVirusScan] = useState(true)
  const [dragging, setDragging] = useState(false)
  const [departmentIds, setDepartmentIds] = useState<string[]>([])
  const [roleIds, setRoleIds] = useState<string[]>([])

  const profile = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.get(),
    staleTime: 60_000,
    enabled: open,
  })
  const departmentsQuery = useQuery({
    queryKey: ['departments', 'file-policy'],
    queryFn: () => departmentsApi.list(),
    staleTime: 60_000,
    enabled: open,
  })
  const rolesQuery = useQuery({
    queryKey: ['roles', 'file-policy'],
    queryFn: () => rolesApi.list(),
    staleTime: 60_000,
    enabled: open,
  })
  const directoriesQuery = useQuery({
    queryKey: ['files', 'directories'],
    queryFn: () => filesApi.directories(),
    staleTime: 30_000,
    enabled: open,
  })

  function getDirectoryFloor(code: string) {
    const match = directoriesQuery.data?.find((item) => item.dirCode === code)
    return normalizeLevel(match?.effectiveLevel || match?.accessLevel || 'L2')
  }

  const directoryFloor = getDirectoryFloor(directory)
  const level =
    levelRank(requestedLevel) < levelRank(directoryFloor)
      ? directoryFloor
      : requestedLevel

  function changeDirectory(next: string) {
    const floor = getDirectoryFloor(next)
    setDirectory(next)
    setLevel(levelRank(level) < levelRank(floor) ? floor : level)
  }

  const operatorRole = profile.data?.roleCodes?.[0] || 'OPERATOR'
  const totalBytes = useMemo(
    () => queue.reduce((sum, item) => sum + item.file.size, 0),
    [queue]
  )
  const uploading = queue.some((item) => item.status === 'uploading')
  const readyCount = queue.filter(
    (item) => item.status === 'pending' || item.status === 'ready'
  ).length

  const uploadMutation = useMutation({
    mutationFn: async () => {
      const targets = queue.filter(
        (item) => item.status === 'pending' || item.status === 'error'
      )
      if (targets.length === 0) {
        throw new Error(t('files.uploadEmpty'))
      }
      let ok = 0
      for (const item of targets) {
        setQueue((current) =>
          current.map((row) =>
            row.id === item.id
              ? {
                  ...row,
                  status: 'uploading',
                  progress: 18,
                  message: t('files.uploadValidating', { percent: 18 }),
                }
              : row
          )
        )
        const timer = window.setInterval(() => {
          setQueue((current) =>
            current.map((row) => {
              if (row.id !== item.id || row.status !== 'uploading') return row
              const next = Math.min(row.progress + 12, 86)
              return {
                ...row,
                progress: next,
                message: t('files.uploadValidating', { percent: next }),
              }
            })
          )
        }, 220)
        try {
          if (levelRank(level) < levelRank(directoryFloor)) {
            throw new Error(
              t('files.policyLevelBelowDirectory', { level: directoryFloor })
            )
          }
          if (level === 'L3' && departmentIds.length === 0) {
            throw new Error(t('files.policyDeptRequired'))
          }
          if (level === 'L4' && roleIds.length === 0) {
            throw new Error(t('files.policyRoleRequired'))
          }
          const uploaded = await filesApi.upload(item.file, directory, {
            accessLevel: level,
            watermarkEnabled: watermark,
          })
          if (level === 'L3' || level === 'L4') {
            await filesApi.updatePolicy(uploaded.id, {
              accessLevel: level,
              watermarkEnabled: watermark,
              lockCopy: false,
              siemAudit: false,
              allowedDepartmentIds: level === 'L3' ? departmentIds : [],
              allowedRoleIds: level === 'L4' ? roleIds : [],
            })
          }
          window.clearInterval(timer)
          setQueue((current) =>
            current.map((row) =>
              row.id === item.id
                ? {
                    ...row,
                    status: 'ready',
                    progress: 100,
                    message: t('files.uploadReady'),
                  }
                : row
            )
          )
          ok += 1
        } catch (error) {
          window.clearInterval(timer)
          const message =
            error instanceof Error ? error.message : t('common.error')
          setQueue((current) =>
            current.map((row) =>
              row.id === item.id
                ? {
                    ...row,
                    status: 'error',
                    progress: 0,
                    message,
                  }
                : row
            )
          )
        }
      }
      return ok
    },
    onSuccess: (ok) => {
      if (ok <= 0) {
        toast.error(t('files.uploadFailed'))
        return
      }
      toast.success(t('files.uploadedBatch', { count: ok }))
      onUploaded()
      resetAndClose()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  function resetAndClose() {
    setQueue([])
    setDirectory(DIRECTORY_OPTIONS[0].value)
    setLevel('L3')
    setWatermark(true)
    setVirusScan(true)
    setDragging(false)
    setDepartmentIds([])
    setRoleIds([])
    onClose()
  }

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list)
    if (incoming.length === 0) return
    const accepted: QueueItem[] = []
    for (const file of incoming) {
      if (file.size > MAX_BYTES) {
        toast.error(t('files.uploadTooLarge', { name: file.name }))
        continue
      }
      accepted.push({
        id: nextId(),
        file,
        progress: 100,
        status: 'pending',
        message: t('files.uploadReady'),
      })
    }
    if (accepted.length === 0) return
    setQueue((current) => [...current, ...accepted])
  }

  function removeItem(id: string) {
    setQueue((current) => current.filter((item) => item.id !== id))
  }

  if (!open) return null

  return (
    <div
      className='fixed inset-0 z-60 flex items-center justify-center p-4'
      role='dialog'
      aria-modal='true'
      aria-labelledby='upload-modal-title'
    >
      <button
        type='button'
        className='absolute inset-0 bg-foreground/20 backdrop-blur-[2px] dark:bg-black/50'
        aria-label={t('common.cancel')}
        onClick={() => {
          if (!uploading) resetAndClose()
        }}
      />
      <div className='relative z-10 flex max-h-[90vh] w-full max-w-150 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl'>
        <div className='flex shrink-0 items-start justify-between border-b border-border px-space-md py-3.5'>
          <div className='flex items-start gap-2.5'>
            <div className='mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
              <MaterialIcon name='cloud_upload' size={20} />
            </div>
            <div>
              <h2
                id='upload-modal-title'
                className='font-headline-sm font-semibold text-foreground'
              >
                {t('files.upload')}
              </h2>
              <p className='mt-0.5 font-label-sm text-muted-foreground'>
                {t('files.uploadSubtitle')}
              </p>
            </div>
          </div>
          <button
            type='button'
            aria-label={t('common.cancel')}
            disabled={uploading}
            onClick={resetAndClose}
            className='rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50'
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='flex flex-1 flex-col gap-space-md overflow-y-auto p-space-md'>
          <input
            ref={inputRef}
            type='file'
            multiple
            className='hidden'
            onChange={(event) => {
              if (event.target.files) addFiles(event.target.files)
              event.target.value = ''
            }}
          />

          <button
            type='button'
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            onDragEnter={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={(event) => {
              event.preventDefault()
              setDragging(false)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              if (event.dataTransfer.files?.length) {
                addFiles(event.dataTransfer.files)
              }
            }}
            className={cn(
              'cursor-pointer rounded-xl border-2 border-dashed border-border bg-muted/30 p-6 text-center transition-colors hover:border-primary/50 hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-60',
              dragging && 'border-primary/50 bg-primary/5'
            )}
          >
            <div className='mx-auto mb-2 flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary'>
              <MaterialIcon name='cloud_upload' size={22} />
            </div>
            <div className='font-body-md-medium text-foreground'>
              {t('files.uploadDropTitle')}
            </div>
            <div className='mt-1 font-label-sm text-muted-foreground'>
              {t('files.uploadDropHint')}
            </div>
          </button>

          {queue.length > 0 ? (
            <div className='flex flex-col gap-2'>
              <div className='flex items-center justify-between font-label-sm text-muted-foreground'>
                <span>{t('files.uploadQueue', { count: queue.length })}</span>
                <span className='font-code-sm text-[11px]'>
                  {t('files.uploadTotalSize', {
                    size: formatBytes(totalBytes),
                  })}
                </span>
              </div>
              {queue.map((item) => {
                const glyph = glyphOf(item.file.name)
                const done = item.status === 'ready'
                const busy = item.status === 'uploading'
                const failed = item.status === 'error'
                return (
                  <div
                    key={item.id}
                    className='flex flex-col gap-1.5 rounded-lg border border-border bg-muted/30 p-2.5'
                  >
                    <div className='flex items-center justify-between gap-2'>
                      <div className='flex min-w-0 items-center gap-2'>
                        <div
                          className={cn(
                            'flex size-7 shrink-0 items-center justify-center rounded',
                            glyph.className
                          )}
                        >
                          <MaterialIcon name={glyph.icon} size={16} />
                        </div>
                        <div className='min-w-0'>
                          <div className='truncate font-body-sm font-medium text-foreground'>
                            {item.file.name}
                          </div>
                          <div className='flex items-center gap-2 font-code-sm text-[11px] text-muted-foreground'>
                            <span>{formatBytes(item.file.size)}</span>
                            {done ? (
                              <span className='inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-300'>
                                <MaterialIcon name='check_circle' size={13} />
                                {t('files.uploadReady')}
                              </span>
                            ) : null}
                            {busy ? (
                              <span className='text-primary'>
                                {item.message}
                              </span>
                            ) : null}
                            {failed ? (
                              <span className='text-red-700 dark:text-red-300'>
                                {item.message}
                              </span>
                            ) : null}
                            {item.status === 'pending' ? (
                              <span className='inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-300'>
                                <MaterialIcon name='check_circle' size={13} />
                                {t('files.uploadReady')}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <button
                        type='button'
                        title={busy ? t('common.cancel') : t('common.delete')}
                        disabled={uploading && !busy}
                        onClick={() => removeItem(item.id)}
                        className={cn(
                          'shrink-0 rounded p-1 transition-colors',
                          done || item.status === 'pending'
                            ? 'text-muted-foreground hover:bg-red-500/15 hover:text-red-700 dark:hover:text-red-300'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        )}
                      >
                        <MaterialIcon
                          name={busy ? 'close' : 'delete'}
                          size={16}
                        />
                      </button>
                    </div>
                    <div className='h-1.5 w-full overflow-hidden rounded-full bg-muted'>
                      <div
                        className={cn(
                          'h-1.5 rounded-full transition-all',
                          done || item.status === 'pending'
                            ? 'bg-emerald-500'
                            : failed
                              ? 'bg-red-500'
                              : 'bg-primary'
                        )}
                        style={{
                          width: `${item.status === 'pending' ? 100 : item.progress}%`,
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : null}

          <div className='flex flex-col gap-1.5'>
            <label className='block font-label-sm font-medium text-muted-foreground'>
              {t('files.uploadDirectory')}
            </label>
            <Select
              value={directory}
              onValueChange={changeDirectory}
              disabled={uploading}
            >
              <SelectTrigger className='h-9 w-full rounded-lg border-input bg-transparent font-body-sm shadow-none'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent position='popper'>
                <SelectGroup>
                  {DIRECTORY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className='flex flex-col gap-1.5'>
            <label className='block font-label-sm font-medium tracking-wider text-muted-foreground uppercase'>
              {t('files.uploadLevelTitle')}
            </label>
            <p className='font-label-sm text-muted-foreground'>
              {t('files.policyLevelFloorHint', { level: directoryFloor })}
            </p>
            <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
              {ACCESS_OPTIONS.map((option) => {
                const active = level === option.id
                const belowFloor =
                  levelRank(option.id) < levelRank(directoryFloor)
                return (
                  <label
                    key={option.id}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border p-2.5 transition-colors',
                      option.span && 'sm:col-span-2',
                      belowFloor
                        ? 'cursor-not-allowed opacity-50'
                        : 'cursor-pointer',
                      active
                        ? 'border-primary/50 bg-primary/10 shadow-xs'
                        : 'border-border hover:bg-muted/50'
                    )}
                  >
                    <input
                      type='radio'
                      name='upload_access_level'
                      checked={active}
                      disabled={uploading || belowFloor}
                      onChange={() => setLevel(option.id)}
                      className='accent-primary focus:ring-0'
                    />
                    <div className='min-w-0 flex-1'>
                      {active ? (
                        <>
                          <div className='flex items-center justify-between'>
                            <span className='font-body-sm font-semibold text-primary'>
                              {t(option.titleKey)}
                            </span>
                            <MaterialIcon
                              name='check_circle'
                              size={14}
                              className='text-primary'
                            />
                          </div>
                          <div className='truncate font-label-sm text-[11px] text-foreground'>
                            {t(option.hintKey)}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className='font-body-sm font-medium text-foreground'>
                            {t(option.titleKey)}
                          </div>
                          <div className='truncate font-label-sm text-[11px] text-muted-foreground'>
                            {t(option.hintKey)}
                          </div>
                        </>
                      )}
                    </div>
                  </label>
                )
              })}
            </div>
            {level === 'L3' ? (
              <DepartmentMultiPicker
                className='mt-2'
                departments={(departmentsQuery.data ?? []).filter(
                  (item) => item.enabled !== false
                )}
                selectedIds={departmentIds}
                pending={departmentsQuery.isPending}
                disabled={uploading}
                listClassName='max-h-[min(28vh,220px)]'
                onChange={setDepartmentIds}
              />
            ) : null}
            {level === 'L4' ? (
              <FilePolicyScopePicker
                className='mt-2'
                label={t('files.policySelectRoles')}
                options={(rolesQuery.data ?? [])
                  .filter((item) => item.enabled !== false)
                  .map((item) => ({ id: String(item.id), name: item.name }))}
                selectedIds={roleIds}
                disabled={uploading}
                emptyHint={t('files.policyRoleEmpty')}
                onToggle={(id, checked) =>
                  setRoleIds((current) =>
                    checked
                      ? current.includes(id)
                        ? current
                        : [...current, id]
                      : current.filter((item) => item !== id)
                  )
                }
                onRemove={(id) =>
                  setRoleIds((current) => current.filter((item) => item !== id))
                }
              />
            ) : null}
          </div>

          <div className='flex flex-col gap-2 border-t border-border/60 pt-2'>
            <label className='flex cursor-pointer items-center gap-2.5'>
              <Checkbox
                checked={watermark}
                disabled={uploading}
                onCheckedChange={(value) => setWatermark(value === true)}
              />
              <span className='font-body-sm text-foreground'>
                {t('files.uploadWatermark')}
              </span>
            </label>
            <label className='flex cursor-pointer items-center gap-2.5'>
              <Checkbox
                checked={virusScan}
                disabled={uploading}
                onCheckedChange={(value) => setVirusScan(value === true)}
              />
              <span className='font-body-sm text-foreground'>
                {t('files.uploadVirusScan')}
              </span>
            </label>
          </div>
        </div>

        <div className='flex shrink-0 flex-col justify-between gap-2 border-t border-border bg-muted/50 px-space-md py-3 sm:flex-row sm:items-center'>
          <div className='flex items-center gap-1.5 font-label-sm text-muted-foreground'>
            <MaterialIcon
              name='verified_user'
              size={15}
              className='text-primary'
            />
            <span>{t('files.uploadAudit', { role: operatorRole })}</span>
          </div>
          <div className='flex items-center gap-space-sm self-end sm:self-auto'>
            <Button
              variant='outline'
              disabled={uploading}
              onClick={resetAndClose}
              className='h-auto rounded-lg px-3.5 py-1.5 font-body-sm'
            >
              {t('common.cancel')}
            </Button>
            <Button
              disabled={readyCount === 0 || uploading}
              isLoading={uploadMutation.isPending}
              onClick={() => uploadMutation.mutate()}
              className='h-auto rounded-lg px-4 py-1.5 font-body-md-medium text-body-sm shadow-xs'
            >
              {t('files.uploadStart', { count: queue.length || readyCount })}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
