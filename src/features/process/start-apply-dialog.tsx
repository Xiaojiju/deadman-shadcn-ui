import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Department, User } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { avatarUrls } from '@/api/http'
import {
  definitionsApi,
  instancesApi,
  processDirectoryApi,
  startDraftsApi,
  type FlowDefinitionSummary,
} from '@/api/process'
import { profileApi } from '@/api/system'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { MaterialIcon } from '@/components/business/material-icon'
import type { UserIdentityData } from '@/components/business/user-identity-data'
import {
  isSystemFieldType,
  isSystemSubmitField,
  parseFormSchema,
  type ProcessFormSchema,
} from '@/features/process/form-schema'
import {
  mapCatalogRoles,
  mapCatalogUsers,
} from '@/features/process/process-assignee-catalog'
import {
  mapDirectoryDepartments,
  mapDirectoryUsers,
} from '@/features/process/process-directory'
import { ProcessFlowPreview } from '@/features/process/process-flow-preview'
import { buildFlowPreviewItems } from '@/features/process/process-flow-preview-data'
import {
  categoryGlyph,
  parseDraftForm,
  summarizeDraftForm,
} from '@/features/process/start-draft-meta'
import {
  membershipDepartments,
  StartFormFieldRow,
} from '@/features/process/start-form-fields'

/** 给审批人预览补上头像地址。 */
async function withCatalogAvatars(users: User[]): Promise<User[]> {
  const avatars = await avatarUrls(users.map((user) => user.avatarFileId))
  return users.map((user) => ({
    ...user,
    avatarUrl: avatars.get(String(user.avatarFileId ?? '')) || undefined,
  }))
}

type Urgency = 'NORMAL' | 'IMPORTANT' | 'URGENT'

/**
 * 发起申请双栏模态：左表单、右审批路径预览，支持自动暂存与手动保存草稿。
 */
export function StartApplyDialog({
  open,
  summary,
  draftId,
  onClose,
}: {
  open: boolean
  summary: FlowDefinitionSummary | null
  draftId?: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [urgency, setUrgency] = useState<Urgency>(
    summary?.urgency === 'IMPORTANT' || summary?.urgency === 'URGENT'
      ? summary.urgency
      : 'NORMAL'
  )
  const [savedDraftId, setSavedDraftId] = useState<string | undefined>(draftId)
  const hydrated = useRef(false)
  const skipAutoSave = useRef(true)

  const detailQuery = useQuery({
    queryKey: ['process-definition', summary?.id],
    queryFn: () => definitionsApi.get(summary!.id),
    enabled: open && Boolean(summary?.id),
  })

  const draftQuery = useQuery({
    queryKey: ['process-start-draft', draftId ?? summary?.defKey],
    queryFn: async () => {
      if (draftId) return startDraftsApi.get(draftId)
      if (!summary?.defKey) return null
      return startDraftsApi.byDefKey(summary.defKey)
    },
    enabled: open && Boolean(draftId || summary?.defKey),
  })

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: profileApi.get,
    enabled: open,
  })

  /** 发起选人/选部门走流程目录，避免 /api/users 数据权限把其他部门人员裁空。 */
  const directoryQuery = useQuery({
    queryKey: ['process-directory'],
    queryFn: () => processDirectoryApi.get(),
    enabled: open,
    staleTime: 60_000,
  })
  const directoryUsers = useMemo(
    () => mapDirectoryUsers(directoryQuery.data?.users ?? []),
    [directoryQuery.data]
  )
  const directoryDepartments = useMemo(
    () => mapDirectoryDepartments(directoryQuery.data?.departments ?? []),
    [directoryQuery.data]
  )

  /** 服务端扫描 DSL 审批人引用并补全展示，替代全量 /api/users、/api/roles。 */
  const assigneeCatalogQuery = useQuery({
    queryKey: ['process-definition-assignee-catalog', summary?.id],
    queryFn: async () => {
      const catalog = await definitionsApi.assigneeCatalog(summary!.id)
      const users = await withCatalogAvatars(
        mapCatalogUsers(catalog.users ?? [])
      )
      return { users, roles: mapCatalogRoles(catalog.roles ?? []) }
    },
    enabled: open && Boolean(summary?.id),
    staleTime: 60_000,
  })

  const schema = useMemo(
    () => parseFormSchema(detailQuery.data?.formSchemaJson),
    [detailQuery.data?.formSchemaJson]
  )

  const needsUserPicker = useMemo(
    () => Boolean(schema?.fields.some((field) => field.type === 'user')),
    [schema]
  )

  const profile = profileQuery.data
  const memberships = useMemo(() => membershipDepartments(profile), [profile])

  useEffect(() => {
    if (!open || hydrated.current || draftQuery.isPending) return
    const parsed = parseDraftForm(draftQuery.data?.formJson)
    const { __urgency: storedUrgency, ...rest } = parsed
    setValues(rest)
    setUrgency(
      storedUrgency === 'IMPORTANT' || storedUrgency === 'URGENT'
        ? storedUrgency
        : 'NORMAL'
    )
    if (draftQuery.data?.id) {
      setSavedDraftId(draftQuery.data.id)
    }
    hydrated.current = true
    skipAutoSave.current = true
  }, [open, draftQuery.isPending, draftQuery.data])

  // 系统字段默认值：发起人只读带出；发起部门默认主部门；目标环境默认第一项。
  useEffect(() => {
    if (!schema) return
    setValues((prev) => {
      const next = { ...prev }
      let changed = false
      for (const field of schema.fields) {
        if (
          profile &&
          field.type === 'system_starter' &&
          !String(next[field.key] ?? '').trim()
        ) {
          next[field.key] =
            profile.nickname || profile.username || profile.userCode
          changed = true
        }
        if (
          field.type === 'environment' &&
          !String(next[field.key] ?? '').trim()
        ) {
          const first = field.options?.[0]?.value
          if (first) {
            next[field.key] = first
            changed = true
          }
        }
        if (
          profile &&
          field.type === 'system_dept' &&
          !String(next[field.key] ?? '').trim()
        ) {
          const primary = profile.primaryDepartment
          if (primary?.id) {
            next[field.key] = primary.id
            changed = true
          } else if (memberships.length === 1) {
            next[field.key] = memberships[0]!.id
            changed = true
          }
        }
      }
      return changed ? next : prev
    })
  }, [schema, profile, memberships])

  const applicantIdentity = useMemo<UserIdentityData | undefined>(() => {
    if (!profile) return undefined
    return {
      name: profile.nickname || profile.username || profile.userCode,
      username: profile.username,
      code: profile.userCode,
      avatarUrl: profile.avatarUrl,
    }
  }, [profile])

  const starterDepartmentId = useMemo(() => {
    const deptField = schema?.fields.find(
      (field) => field.type === 'system_dept'
    )
    const fromForm = deptField ? String(values[deptField.key] ?? '').trim() : ''
    if (fromForm) return fromForm
    return profile?.primaryDepartment?.id || memberships[0]?.id || undefined
  }, [schema, values, profile, memberships])

  const selectedDeptLabel = useMemo(() => {
    if (!starterDepartmentId) {
      return profile?.primaryDepartment?.name || t('common.dash')
    }
    const fromMembership = memberships.find(
      (item) => item.id === starterDepartmentId
    )
    if (fromMembership) return fromMembership.name
    const fromAll = directoryDepartments.find(
      (item) => item.id === starterDepartmentId
    )
    return fromAll?.name || profile?.primaryDepartment?.name || t('common.dash')
  }, [starterDepartmentId, memberships, directoryDepartments, profile, t])

  const fieldContext = useMemo(
    () => ({
      profile,
      departments: directoryDepartments,
      users: needsUserPicker ? directoryUsers : [],
    }),
    [profile, directoryDepartments, directoryUsers, needsUserPicker]
  )

  const previewUsers = useMemo(() => {
    const catalog = assigneeCatalogQuery.data?.users ?? []
    if (!needsUserPicker) return catalog
    if (directoryUsers.length === 0) return catalog
    const byId = new Map(catalog.map((user) => [user.id, user]))
    for (const user of directoryUsers) byId.set(user.id, user)
    return [...byId.values()]
  }, [assigneeCatalogQuery.data?.users, needsUserPicker, directoryUsers])

  const previewRoles = assigneeCatalogQuery.data?.roles ?? []

  const saveDraftMutation = useMutation({
    mutationFn: (method: 'AUTO' | 'MANUAL') => {
      if (!summary) throw new Error(t('common.error'))
      const meta = summarizeDraftForm(schema, values)
      return startDraftsApi.save({
        id: savedDraftId,
        defKey: summary.defKey,
        title: meta.title,
        saveMethod: method,
        urgency,
        formJson: JSON.stringify({ ...values, __urgency: urgency }),
        filledCount: meta.filledCount,
        totalCount: meta.totalCount,
        attachmentCount: meta.attachmentCount,
        summaryText: meta.summaryText,
      })
    },
    onSuccess: (draft, method) => {
      setSavedDraftId(draft.id)
      void queryClient.invalidateQueries({ queryKey: ['process-start-drafts'] })
      if (method === 'MANUAL') toast.success(t('process.startDraftOk'))
    },
    onError: (error: Error, method) => {
      if (method === 'MANUAL') toast.error(error.message || t('common.error'))
    },
  })

  useEffect(() => {
    if (!open || !hydrated.current || !summary) return
    if (skipAutoSave.current) {
      skipAutoSave.current = false
      return
    }
    const meta = summarizeDraftForm(schema, values)
    if (!savedDraftId && meta.filledCount === 0) return
    const timer = window.setTimeout(() => {
      saveDraftMutation.mutate('AUTO')
    }, 1200)
    return () => window.clearTimeout(timer)
    // 仅在表单内容变化时自动暂存
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, urgency, open, summary?.defKey])

  const startMutation = useMutation({
    mutationFn: async () => {
      if (!summary) throw new Error(t('common.error'))
      const editable = collectEditableValues(schema, values)
      if (!schema) {
        const title = String(values.title ?? '').trim()
        if (!title) throw new Error(t('process.startSubmitNeedTitle'))
      } else {
        for (const field of schema.fields) {
          if (
            field.type === 'system_biz_no' ||
            field.type === 'system_biz_trigger' ||
            field.type === 'system_starter'
          ) {
            continue
          }
          if (field.type === 'system_dept') {
            const raw = values[field.key]
            if (
              memberships.length > 0 &&
              (raw == null || String(raw).trim() === '')
            ) {
              throw new Error(`${field.label} ${t('common.required')}`)
            }
            continue
          }
          if (!field.required) continue
          const raw = values[field.key]
          const empty =
            raw == null ||
            (typeof raw === 'string' && !raw.trim()) ||
            (Array.isArray(raw) && raw.length === 0)
          if (empty) {
            throw new Error(`${field.label} ${t('common.required')}`)
          }
        }
      }
      return instancesApi.start({
        defKey: summary.defKey,
        formJson: JSON.stringify({
          ...editable,
          __urgency: urgency,
          ...(starterDepartmentId
            ? { __starterDepartmentId: starterDepartmentId }
            : {}),
        }),
      })
    },
    onSuccess: (detail) => {
      void queryClient.invalidateQueries({ queryKey: ['process-tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['process-instances'] })
      void queryClient.invalidateQueries({ queryKey: ['process-start-drafts'] })
      toast.success(t('process.startSubmitOk', { bizNo: detail.bizNo }))
      onClose()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  if (!summary) return null

  const roleCode = profile?.roleCodes?.[0]
  const applicantName =
    profile?.nickname ||
    profile?.username ||
    profile?.userCode ||
    t('common.dash')
  const applicant =
    roleCode || profile?.username
      ? `${applicantName} (${roleCode || profile?.username})`
      : applicantName
  const formTitle = schema?.title || summary.title
  const glyph = categoryGlyph(summary.category, summary.title)
  const deptPath =
    departmentPathLabel(
      starterDepartmentId,
      directoryDepartments,
      selectedDeptLabel
    ) || selectedDeptLabel
  const previewItems = buildFlowPreviewItems(detailQuery.data?.dsl, {
    formValues: values,
    departments: directoryDepartments,
    users: previewUsers,
    starterDepartmentId,
  })
  const routeNodes = previewItems.filter(
    (item) =>
      item.kind === 'node' &&
      item.type !== 'END' &&
      !item.skipped &&
      !item.inactive
  )
  const etaHours = routeNodes.reduce((sum, item) => {
    if (item.kind !== 'node') return sum
    const hours = Number(item.slaHours ?? 0)
    return Number.isFinite(hours) ? sum + hours : sum
  }, 0)
  const routeEta =
    etaHours > 0
      ? t('process.startRouteEta', {
          hours: Number.isInteger(etaHours)
            ? String(etaHours)
            : etaHours.toFixed(1),
        })
      : ''
  const visibleFields = schema
    ? schema.fields.filter((field) => {
        if (field.type === 'system_starter' || field.type === 'system_biz_no') {
          return false
        }
        if (field.type === 'system_dept' && memberships.length <= 1) {
          return false
        }
        return true
      })
    : []

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('process.startApplyTitle', { title: summary.title })}
      className='max-h-[88vh] max-w-5xl rounded-2xl'
      bodyClassName='max-h-[min(72vh,720px)] overflow-hidden p-0'
      headerClassName='items-center px-6 py-4'
      footerClassName='justify-between bg-surface-muted-light/60 px-6 py-4'
      header={
        <div className='flex min-w-0 items-center gap-3'>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-status-info-bg-light text-status-info'>
            <MaterialIcon name={glyph} size={20} />
          </div>
          <div className='flex min-w-0 flex-wrap items-center gap-2.5'>
            <h2 className='truncate text-[16px] font-semibold text-foreground-light'>
              {t('process.startApplyTitle', { title: summary.title })}
            </h2>
            {summary.category ? (
              <span className='inline-flex shrink-0 items-center rounded-md bg-status-info-bg-light px-2 py-0.5 text-[12px] font-medium text-status-info'>
                {summary.category}
              </span>
            ) : null}
            <span className='inline-flex shrink-0 items-center rounded bg-surface-subtle-light px-1.5 py-0.5 font-code-sm text-[11px] font-medium text-foreground-muted-light'>
              v{summary.version}
            </span>
          </div>
        </div>
      }
      footer={
        <>
          <span className='hidden items-center gap-1.5 text-xs text-foreground-muted-light sm:inline-flex'>
            <MaterialIcon
              name='verified_user'
              size={16}
              className='text-foreground-muted-light'
            />
            {t('process.startAuditHint')}
          </span>
          <div className='ml-auto flex items-center gap-2.5'>
            <Button
              variant='outline'
              className='h-9 px-4 text-xs'
              onClick={onClose}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant='outline'
              className='h-9 px-4 text-xs'
              disabled={saveDraftMutation.isPending}
              onClick={() => saveDraftMutation.mutate('MANUAL')}
            >
              {t('process.startSaveDraft')}
            </Button>
            <Button
              className='h-9 bg-secondary px-4 text-xs text-on-secondary hover:bg-secondary/90'
              disabled={startMutation.isPending || detailQuery.isLoading}
              onClick={() => startMutation.mutate()}
            >
              {t('process.startSubmit')}
            </Button>
          </div>
        </>
      }
    >
      <div className='flex min-h-0 flex-col overflow-hidden lg:flex-row'>
        <div className='max-h-[min(72vh,720px)] min-w-0 flex-1 space-y-6 overflow-y-auto p-6'>
          <div className='flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-light bg-surface-muted-light p-3.5 text-xs text-foreground-muted-light'>
            <MetaInline
              icon='person'
              label={t('process.startApplicant')}
              value={applicant}
            />
            <MetaInline
              icon='corporate_fare'
              label={t('process.startDept')}
              value={deptPath}
            />
            <MetaInline
              icon='schedule'
              label={t('process.startAppliedAt')}
              value={t('process.startAppliedAtAuto')}
            />
          </div>

          <div className='space-y-4'>
            <div className='flex items-center justify-between'>
              <h3 className='text-[14px] font-semibold text-foreground-light'>
                {t('process.startFormInfo')}
              </h3>
              <span className='text-xs text-foreground-muted-light'>
                <span className='text-status-destructive'>*</span>{' '}
                {t('process.startRequiredHint')}
              </span>
            </div>

            {detailQuery.isLoading ? (
              <p className='font-body-sm text-foreground-muted-light'>
                {t('process.startLoadingDetail')}
              </p>
            ) : schema ? (
              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                {visibleFields.map((field) => (
                  <StartFormFieldRow
                    key={field.key}
                    field={field}
                    value={values[field.key]}
                    context={fieldContext}
                    onChange={(next) =>
                      setValues((prev) => ({ ...prev, [field.key]: next }))
                    }
                  />
                ))}
              </div>
            ) : (
              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <div className='sm:col-span-2'>
                  <label className='mb-1.5 block text-xs font-medium text-foreground-light'>
                    {t('process.startFallbackTitle')}
                    <span className='ml-0.5 text-status-destructive'>*</span>
                  </label>
                  <Input
                    className='h-9 rounded-lg text-xs'
                    value={String(values.title ?? '')}
                    placeholder={t('process.startFallbackTitle')}
                    onChange={(event) =>
                      setValues((prev) => ({
                        ...prev,
                        title: event.target.value,
                      }))
                    }
                  />
                </div>
                <div className='sm:col-span-2'>
                  <label className='mb-1.5 block text-xs font-medium text-foreground-light'>
                    {t('process.startFallbackRemark')}
                  </label>
                  <Textarea
                    className='min-h-24 rounded-lg p-3 text-xs leading-relaxed'
                    value={String(values.remark ?? '')}
                    onChange={(event) =>
                      setValues((prev) => ({
                        ...prev,
                        remark: event.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            )}

            <div>
              <div className='mb-1.5 text-xs font-medium text-foreground-light'>
                {t('process.startUrgency')}
              </div>
              <div
                className='flex flex-wrap gap-2.5'
                role='radiogroup'
                aria-label={t('process.startUrgency')}
              >
                {(
                  [
                    ['NORMAL', 'process.startUrgencyPlain', false],
                    ['IMPORTANT', 'process.startUrgencyRush', true],
                    ['URGENT', 'process.startUrgencyCritical', false],
                  ] as const
                ).map(([key, labelKey, warn]) => {
                  const active = urgency === key
                  return (
                    <label
                      key={key}
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors',
                        active && warn
                          ? 'border-amber-300 bg-amber-50/70 font-medium text-amber-800'
                          : active
                            ? 'border-secondary bg-secondary-fixed/40 font-medium text-secondary'
                            : 'border-border-light bg-surface-light text-foreground-muted-light hover:bg-surface-muted-light'
                      )}
                    >
                      <input
                        type='radio'
                        className={cn(
                          'size-3.5',
                          warn ? 'accent-amber-600' : 'accent-secondary'
                        )}
                        name='start-urgency'
                        checked={active}
                        onChange={() => setUrgency(key)}
                      />
                      {t(labelKey)}
                    </label>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        <div className='flex max-h-[min(72vh,720px)] w-full shrink-0 flex-col overflow-y-auto border-t border-border-light bg-surface-muted-light/60 p-6 lg:w-[380px] lg:border-t-0 lg:border-l'>
          <div className='mb-6 flex flex-col gap-2'>
            <h3 className='text-[14px] font-semibold text-foreground-light'>
              {t('process.startFlowPreview')}
            </h3>
            <span className='inline-flex items-center gap-1.5 self-start rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700'>
              <span className='size-1.5 rounded-full bg-emerald-500' />
              {t('process.startRouteMatchedDetail', {
                count: routeNodes.length,
                eta: routeEta,
              })}
            </span>
          </div>

          <ProcessFlowPreview
            items={previewItems}
            variant='start'
            formTitle={formTitle}
            emptyText={t('process.startLoadingDetail')}
            applicant={applicantIdentity}
            applicantCode={profile?.userCode || profile?.username || undefined}
            users={previewUsers}
            roles={previewRoles}
            departments={directoryDepartments}
            formValues={values}
            starterDepartmentId={starterDepartmentId}
          />
        </div>
      </div>
    </Dialog>
  )
}

function MetaInline({
  icon,
  label,
  value,
}: {
  icon: string
  label: string
  value: string
}) {
  return (
    <div className='flex items-center gap-2'>
      <MaterialIcon
        name={icon}
        size={16}
        className='text-foreground-muted-light'
      />
      <span className='text-foreground-muted-light'>{label}：</span>
      <span className='font-medium text-foreground-light'>{value}</span>
    </div>
  )
}

/** 从当前部门向上拼出「上级 · 本级」路径。 */
function departmentPathLabel(
  departmentId: string | undefined,
  departments: Department[],
  fallback: string
) {
  if (!departmentId) return fallback
  const byId = new Map(departments.map((item) => [item.id, item]))
  const names: string[] = []
  let cursor = byId.get(departmentId)
  const visited = new Set<string>()
  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id)
    names.unshift(cursor.name)
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined
  }
  return names.length > 0 ? names.join(' · ') : fallback
}

function collectEditableValues(
  schema: ProcessFormSchema | null,
  values: Record<string, unknown>
) {
  if (!schema) {
    return {
      title: values.title ?? '',
      remark: values.remark ?? '',
    }
  }
  const out: Record<string, unknown> = {}
  for (const field of schema.fields) {
    if (isSystemFieldType(field.type) && !isSystemSubmitField(field.type)) {
      continue
    }
    if (field.key in values) out[field.key] = values[field.key]
  }
  return out
}
