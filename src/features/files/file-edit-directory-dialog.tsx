import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  filesApi,
  type FileDirectory,
  type UpdateFileDirectoryPayload,
} from '@/api/files'
import { departmentsApi, profileApi, rolesApi } from '@/api/system'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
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

function toIdList(raw?: Array<string | number> | null): string[] {
  if (!raw?.length) return []
  return raw.map((item) => String(item)).filter(Boolean)
}

type AccessLevel = 'L1' | 'L2' | 'L3' | 'L4'
type PolicyMode = 'INHERIT' | 'CUSTOM'

const ROOT_VALUE = '__root__'

const LEVEL_OPTIONS: { id: AccessLevel; labelKey: string }[] = [
  { id: 'L1', labelKey: 'files.createFolderLevelL1' },
  { id: 'L2', labelKey: 'files.createFolderLevelL2' },
  { id: 'L3', labelKey: 'files.createFolderLevelL3' },
  { id: 'L4', labelKey: 'files.createFolderLevelL4' },
]

/** 收集目录自身及全部子孙 ID，编辑时禁止选为上级。 */
function collectSelfAndDescendantIds(
  directories: FileDirectory[],
  rootId: string
): Set<string> {
  const blocked = new Set<string>([rootId])
  let grew = true
  while (grew) {
    grew = false
    for (const item of directories) {
      const id = String(item.id)
      const parent =
        item.parentId != null && String(item.parentId) !== ''
          ? String(item.parentId)
          : null
      if (parent && blocked.has(parent) && !blocked.has(id)) {
        blocked.add(id)
        grew = true
      }
    }
  }
  return blocked
}

function normalizeAccessLevel(value?: string | null): AccessLevel {
  if (value === 'L1' || value === 'L2' || value === 'L3' || value === 'L4') {
    return value
  }
  return 'L4'
}

/**
 * 编辑文件夹弹窗：名称 / 上级 / 备注 / 权限策略 / 水印（系统默认目录不可编辑）。
 */
export function FileEditDirectoryDialog({
  open,
  directory,
  directories,
  onClose,
  onUpdated,
}: {
  open: boolean
  directory: FileDirectory | null | undefined
  directories: FileDirectory[]
  onClose: () => void
  onUpdated: (updated: FileDirectory) => void
}) {
  const { t } = useTranslation()
  const [parentValue, setParentValue] = useState(ROOT_VALUE)
  const [dirName, setDirName] = useState('')
  const [remark, setRemark] = useState('')
  const [policyMode, setPolicyMode] = useState<PolicyMode>('INHERIT')
  const [accessLevel, setAccessLevel] = useState<AccessLevel>('L4')
  const [departmentIds, setDepartmentIds] = useState<string[]>([])
  const [roleIds, setRoleIds] = useState<string[]>([])
  const [inheritWatermark, setInheritWatermark] = useState(true)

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
  const operatorRole = profile.data?.roleCodes?.[0] || 'OPERATOR'

  const blockedParentIds = useMemo(() => {
    if (!directory) return new Set<string>()
    return collectSelfAndDescendantIds(directories, String(directory.id))
  }, [directories, directory])

  const parentOptions = useMemo(() => {
    return [
      {
        value: ROOT_VALUE,
        label: t('files.createFolderRoot'),
        effectiveLevel: 'L2' as string,
      },
      ...directories
        .filter((item) => !blockedParentIds.has(String(item.id)))
        .map((item) => ({
          value: String(item.id),
          label: item.pathLabel || `/ ${item.dirName}`,
          effectiveLevel: item.effectiveLevel || item.accessLevel || 'L2',
        })),
    ]
  }, [directories, blockedParentIds, t])

  const selectedParent = parentOptions.find((item) => item.value === parentValue)
  const inheritLevelLabel = levelDisplay(
    selectedParent?.effectiveLevel || 'L2',
    t
  )

  useEffect(() => {
    if (!open || !directory) return
    const preferredParent =
      directory.parentId != null &&
      String(directory.parentId) !== '' &&
      !blockedParentIds.has(String(directory.parentId))
        ? String(directory.parentId)
        : ROOT_VALUE
    setParentValue(preferredParent)
    setDirName(directory.dirName || '')
    setRemark(directory.remark || '')
    const mode =
      directory.policyMode === 'CUSTOM' ? 'CUSTOM' : ('INHERIT' as PolicyMode)
    setPolicyMode(mode)
    setAccessLevel(normalizeAccessLevel(directory.accessLevel))
    setDepartmentIds(toIdList(directory.allowedDepartmentIds))
    setRoleIds(toIdList(directory.allowedRoleIds))
    setInheritWatermark(Boolean(directory.inheritWatermark))
  }, [open, directory, blockedParentIds])

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!directory) {
        throw new Error(t('files.editFolderMissing'))
      }
      if (directory.systemBuiltin) {
        throw new Error(t('files.editFolderSystemProtected'))
      }
      const name = dirName.trim()
      if (!name) {
        throw new Error(t('files.createFolderNameRequired'))
      }
      if (name.length > 64) {
        throw new Error(t('files.createFolderNameMax'))
      }
      if (policyMode === 'CUSTOM' && accessLevel === 'L3' && departmentIds.length === 0) {
        throw new Error(t('files.policyDeptRequired'))
      }
      if (policyMode === 'CUSTOM' && accessLevel === 'L4' && roleIds.length === 0) {
        throw new Error(t('files.policyRoleRequired'))
      }
      const payload: UpdateFileDirectoryPayload = {
        parentId: parentValue === ROOT_VALUE ? null : parentValue,
        dirName: name,
        remark: remark.trim() || undefined,
        policyMode,
        accessLevel: policyMode === 'CUSTOM' ? accessLevel : undefined,
        allowedDepartmentIds:
          policyMode === 'CUSTOM' && accessLevel === 'L3' ? departmentIds : [],
        allowedRoleIds:
          policyMode === 'CUSTOM' && accessLevel === 'L4' ? roleIds : [],
        inheritWatermark,
      }
      return filesApi.updateDirectory(String(directory.id), payload)
    },
    onSuccess: (updated) => {
      toast.success(t('files.editFolderSuccess', { name: updated.dirName }))
      onUpdated(updated)
      onClose()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  if (!open || !directory) return null

  return (
    <div
      className='fixed inset-0 z-[60] flex items-center justify-center p-4'
      role='dialog'
      aria-modal='true'
      aria-labelledby='edit-folder-modal-title'
    >
      <button
        type='button'
        className='absolute inset-0 bg-foreground/20 backdrop-blur-[2px] dark:bg-black/50'
        aria-label={t('common.cancel')}
        disabled={updateMutation.isPending}
        onClick={() => {
          if (!updateMutation.isPending) onClose()
        }}
      />
      <div className='relative z-10 w-full max-w-[540px] overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl'>
        <div className='flex items-start justify-between gap-4 border-b border-border px-6 py-4'>
          <div className='flex items-start gap-3'>
            <div className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
              <MaterialIcon name='edit' size={22} />
            </div>
            <div>
              <h2
                id='edit-folder-modal-title'
                className='font-headline-sm font-semibold text-foreground'
              >
                {t('files.editFolderTitle')}
              </h2>
              <p className='mt-0.5 font-label-sm text-muted-foreground'>
                {t('files.editFolderSubtitle')}
              </p>
            </div>
          </div>
          <button
            type='button'
            aria-label={t('common.cancel')}
            disabled={updateMutation.isPending}
            onClick={onClose}
            className='rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
          >
            <MaterialIcon name='close' size={20} />
          </button>
        </div>

        <div className='flex max-h-[calc(100vh-180px)] flex-col gap-4 overflow-y-auto p-6'>
          <div>
            <label className='mb-1.5 block font-body-sm font-medium text-foreground'>
              {t('files.createFolderParent')}
            </label>
            <Select
              value={parentValue}
              onValueChange={setParentValue}
              disabled={updateMutation.isPending}
            >
              <SelectTrigger className='h-9 w-full rounded-lg border-input bg-transparent font-body-sm text-foreground shadow-none'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent position='popper'>
                <SelectGroup>
                  {parentOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <p className='mt-1 font-label-sm text-muted-foreground'>
              {t('files.editFolderParentHint')}
            </p>
          </div>

          <div>
            <div className='mb-1.5 flex items-center justify-between'>
              <label className='font-body-sm font-medium text-foreground'>
                {t('files.createFolderName')}{' '}
                <span className='text-red-600 dark:text-red-300'>*</span>
              </label>
              <span className='font-label-sm text-[11px] text-muted-foreground'>
                {t('files.createFolderNameMaxHint')}
              </span>
            </div>
            <input
              value={dirName}
              maxLength={64}
              onChange={(event) => setDirName(event.target.value)}
              placeholder={t('files.createFolderNamePlaceholder')}
              className='h-9 w-full rounded-lg border border-input bg-transparent px-3 font-body-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-brand focus:ring-2 focus:ring-brand/20'
            />
          </div>

          <div>
            <label className='mb-1.5 block font-body-sm font-medium text-foreground'>
              {t('files.createFolderRemark')}{' '}
              <span className='font-label-sm font-normal text-muted-foreground'>
                {t('files.createFolderOptional')}
              </span>
            </label>
            <textarea
              value={remark}
              rows={2}
              onChange={(event) => setRemark(event.target.value)}
              placeholder={t('files.createFolderRemarkPlaceholder')}
              className='w-full resize-none rounded-lg border border-input bg-transparent p-3 font-body-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-brand focus:ring-2 focus:ring-brand/20'
            />
          </div>

          <div className='flex flex-col gap-2'>
            <label className='block font-body-sm font-medium text-foreground'>
              {t('files.createFolderPolicy')}
            </label>
            <div className='flex flex-col gap-2'>
              <label
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 transition-colors',
                  policyMode === 'INHERIT'
                    ? 'border-primary/50 bg-primary/10'
                    : 'border-border hover:bg-muted/40'
                )}
              >
                <input
                  type='radio'
                  name='edit_folder_policy_mode'
                  checked={policyMode === 'INHERIT'}
                  onChange={() => setPolicyMode('INHERIT')}
                  className='accent-primary focus:ring-0'
                />
                <span className='font-body-sm font-medium text-foreground'>
                  {t('files.createFolderInherit', { level: inheritLevelLabel })}
                </span>
              </label>

              <div className='flex flex-col gap-2.5 rounded-lg border border-border p-2.5'>
                <label className='flex cursor-pointer items-center gap-2.5'>
                  <input
                    type='radio'
                    name='edit_folder_policy_mode'
                    checked={policyMode === 'CUSTOM'}
                    onChange={() => setPolicyMode('CUSTOM')}
                    className='accent-primary focus:ring-0'
                  />
                  <span className='font-body-sm font-medium text-foreground'>
                    {t('files.createFolderCustom')}
                  </span>
                </label>
                <div className='grid grid-cols-4 gap-1.5 pl-6'>
                  {LEVEL_OPTIONS.map((option) => {
                    const active =
                      policyMode === 'CUSTOM' && accessLevel === option.id
                    return (
                      <button
                        key={option.id}
                        type='button'
                        disabled={policyMode !== 'CUSTOM' || updateMutation.isPending}
                        onClick={() => setAccessLevel(option.id)}
                        className={cn(
                          'rounded border px-2 py-1.5 text-center text-[11px] font-medium transition-colors',
                          active
                            ? 'border-primary/50 bg-primary/10 font-semibold text-primary'
                            : 'border-border bg-transparent text-muted-foreground hover:bg-muted/50',
                          policyMode !== 'CUSTOM' && 'cursor-not-allowed opacity-60'
                        )}
                      >
                        {t(option.labelKey)}
                      </button>
                    )
                  })}
                </div>
                {policyMode === 'CUSTOM' && accessLevel === 'L3' ? (
                  <div className='pl-6'>
                    <DepartmentMultiPicker
                      departments={(departmentsQuery.data ?? []).filter(
                        (item) => item.enabled !== false
                      )}
                      selectedIds={departmentIds}
                      pending={departmentsQuery.isPending}
                      disabled={updateMutation.isPending}
                      listClassName='max-h-[min(28vh,220px)]'
                      onChange={setDepartmentIds}
                    />
                  </div>
                ) : null}
                {policyMode === 'CUSTOM' && accessLevel === 'L4' ? (
                  <div className='pl-6'>
                    <FilePolicyScopePicker
                      label={t('files.policySelectRoles')}
                      options={(rolesQuery.data ?? [])
                        .filter((item) => item.enabled !== false)
                        .map((item) => ({
                          id: String(item.id),
                          name: item.name,
                        }))}
                      selectedIds={roleIds}
                      disabled={updateMutation.isPending}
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
                        setRoleIds((current) =>
                          current.filter((item) => item !== id)
                        )
                      }
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <label className='flex cursor-pointer items-center gap-2.5 pt-1'>
            <input
              type='checkbox'
              checked={inheritWatermark}
              onChange={(event) => setInheritWatermark(event.target.checked)}
              className='rounded border-border accent-primary focus:ring-0'
            />
            <span className='font-body-sm text-foreground'>
              {t('files.createFolderWatermark')}
            </span>
          </label>
        </div>

        <div className='flex items-center justify-between gap-4 border-t border-border bg-muted/50 px-6 py-4'>
          <div className='flex items-center gap-1.5 font-label-sm text-[11px] text-muted-foreground'>
            <MaterialIcon
              name='verified_user'
              size={15}
              className='text-primary'
            />
            <span>{t('files.createFolderAudit', { role: operatorRole })}</span>
          </div>
          <div className='flex shrink-0 items-center gap-2'>
            <Button
              variant='outline'
              disabled={updateMutation.isPending}
              onClick={onClose}
              className='h-auto rounded-lg px-3.5 py-1.5 font-body-sm'
            >
              {t('common.cancel')}
            </Button>
            <Button
              disabled={
                updateMutation.isPending ||
                !dirName.trim() ||
                (policyMode === 'CUSTOM' &&
                  accessLevel === 'L3' &&
                  departmentIds.length === 0) ||
                (policyMode === 'CUSTOM' &&
                  accessLevel === 'L4' &&
                  roleIds.length === 0)
              }
              isLoading={updateMutation.isPending}
              onClick={() => updateMutation.mutate()}
              className='h-auto rounded-lg px-4 py-1.5 font-body-md-medium text-body-sm shadow-xs'
            >
              {t('files.editFolderConfirm')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function levelDisplay(
  level: string,
  t: (key: string, options?: Record<string, unknown>) => string
) {
  const key = `files.createFolderLevel${level}` as const
  const translated = t(key)
  if (translated !== key) return translated
  return level
}
