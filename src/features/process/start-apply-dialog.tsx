import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  definitionsApi,
  instancesApi,
  type FlowAssigneeRole,
  type FlowAssigneeUser,
  type FlowDefinitionSummary,
} from '@/api/process'
import { avatarUrls } from '@/api/http'
import { departmentsApi, profileApi, usersApi } from '@/api/system'
import type { Role, User } from '@/types/system'
import { cn, formatDateTime } from '@/lib/utils'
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
import { ProcessFlowPreview } from '@/features/process/process-flow-preview'
import {
  membershipDepartments,
  StartFormFieldRow,
} from '@/features/process/start-form-fields'

/** 将服务端审批人用户摘要转为预览用的精简 User。 */
async function mapCatalogUsers(rows: FlowAssigneeUser[]): Promise<User[]> {
  const avatars = await avatarUrls(rows.map((row) => row.avatarFileId ?? undefined))
  return rows.map((row) => {
    const id = String(row.id)
    return {
      id,
      code: row.userCode || id,
      name: row.nickname || row.username || row.userCode || id,
      username: row.username ?? '',
      phone: '',
      avatarUrl: avatars.get(String(row.avatarFileId ?? '')) || undefined,
      avatarFileId: row.avatarFileId ? String(row.avatarFileId) : undefined,
      department: row.primaryDepartmentName ?? '',
      departmentIds: [],
      positionBindings: [],
      jobTitle: row.primaryPositionName ?? undefined,
      role: '',
      roleCodes: [],
      roleNames: [],
      protected: false,
      enabled: true,
      createdAt: '',
    } satisfies User
  })
}

/** 将服务端审批角色摘要转为预览用的精简 Role。 */
function mapCatalogRoles(rows: FlowAssigneeRole[]): Role[] {
  return rows.map((row) => ({
    id: String(row.id),
    name: row.roleName,
    code: row.roleCode,
    members: 0,
    enabled: true,
    description: '',
    systemBuiltin: false,
  }))
}

const DRAFT_PREFIX = 'process-start-draft:'

type Urgency = 'NORMAL' | 'IMPORTANT' | 'URGENT'

function draftKey(defKey: string) {
  return `${DRAFT_PREFIX}${defKey}`
}

function readDraft(defKey: string): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(draftKey(defKey))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function writeDraft(defKey: string, values: Record<string, unknown>) {
  localStorage.setItem(draftKey(defKey), JSON.stringify(values))
}

function clearDraft(defKey: string) {
  localStorage.removeItem(draftKey(defKey))
}

function categoryGlyph(category?: string, title?: string) {
  const hay = `${category ?? ''} ${title ?? ''}`.toLowerCase()
  if (/采购|资产|procure|asset|购物/.test(hay)) return 'shopping_cart_checkout'
  if (/安全|权限|堡垒|防火墙|sec|security/.test(hay)) return 'security'
  if (/财务|报销|法务|合同|fin|legal|expense/.test(hay)) return 'receipt_long'
  if (/人事|行政|请假|出差|hr|leave/.test(hay)) return 'badge'
  return 'account_tree'
}

/**
 * 发起申请双栏模态：左表单、右审批路径预览。
 */
export function StartApplyDialog({
  open,
  summary,
  onClose,
}: {
  open: boolean
  summary: FlowDefinitionSummary | null
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const [draft] = useState(() => (summary ? readDraft(summary.defKey) : null))
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const { __urgency: _urgency, ...rest } = draft ?? {}
    return rest
  })
  const [urgency, setUrgency] = useState<Urgency>(() => {
    const value = draft?.__urgency
    return value === 'IMPORTANT' || value === 'URGENT' ? value : 'NORMAL'
  })
  const [draftHint, setDraftHint] = useState(Boolean(draft))

  const detailQuery = useQuery({
    queryKey: ['process-definition', summary?.id],
    queryFn: () => definitionsApi.get(summary!.id),
    enabled: open && Boolean(summary?.id),
  })

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: profileApi.get,
    enabled: open,
  })

  const departmentsQuery = useQuery({
    queryKey: ['departments', 'process-start'],
    queryFn: () => departmentsApi.list(),
    enabled: open,
    staleTime: 60_000,
  })

  /** 服务端扫描 DSL 审批人引用并补全展示，替代全量 /api/users、/api/roles。 */
  const assigneeCatalogQuery = useQuery({
    queryKey: ['process-definition-assignee-catalog', summary?.id],
    queryFn: async () => {
      const catalog = await definitionsApi.assigneeCatalog(summary!.id)
      const [users, roles] = await Promise.all([
        mapCatalogUsers(catalog.users ?? []),
        Promise.resolve(mapCatalogRoles(catalog.roles ?? [])),
      ])
      return { users, roles }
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

  /** 仅当表单含 user 控件时才拉用户列表供选择器；预览不再依赖全量用户。 */
  const usersPickerQuery = useQuery({
    queryKey: ['users', 'process-start-picker'],
    queryFn: () => usersApi.list(),
    enabled: open && needsUserPicker,
    staleTime: 60_000,
  })

  const profile = profileQuery.data
  const memberships = useMemo(
    () => membershipDepartments(profile),
    [profile]
  )

  // 系统字段默认值：发起人只读带出；发起部门默认主部门，多部门可改选。
  useEffect(() => {
    if (!schema || !profile) return
    setValues((prev) => {
      const next = { ...prev }
      let changed = false
      for (const field of schema.fields) {
        if (field.type === 'system_starter' && !String(next[field.key] ?? '').trim()) {
          next[field.key] =
            profile.nickname || profile.username || profile.userCode
          changed = true
        }
        if (field.type === 'system_dept' && !String(next[field.key] ?? '').trim()) {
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
    const deptField = schema?.fields.find((field) => field.type === 'system_dept')
    const fromForm = deptField ? String(values[deptField.key] ?? '').trim() : ''
    if (fromForm) return fromForm
    return (
      profile?.primaryDepartment?.id ||
      memberships[0]?.id ||
      undefined
    )
  }, [schema, values, profile, memberships])

  const selectedDeptLabel = useMemo(() => {
    if (!starterDepartmentId) {
      return profile?.primaryDepartment?.name || t('common.dash')
    }
    const fromMembership = memberships.find(
      (item) => item.id === starterDepartmentId
    )
    if (fromMembership) return fromMembership.name
    const fromAll = (departmentsQuery.data ?? []).find(
      (item) => item.id === starterDepartmentId
    )
    return fromAll?.name || profile?.primaryDepartment?.name || t('common.dash')
  }, [
    starterDepartmentId,
    memberships,
    departmentsQuery.data,
    profile,
    t,
  ])

  const fieldContext = useMemo(
    () => ({
      profile,
      departments: departmentsQuery.data ?? [],
      users: usersPickerQuery.data ?? [],
    }),
    [profile, departmentsQuery.data, usersPickerQuery.data]
  )

  const previewUsers = useMemo(() => {
    const catalog = assigneeCatalogQuery.data?.users ?? []
    if (!needsUserPicker) return catalog
    const picker = usersPickerQuery.data ?? []
    if (picker.length === 0) return catalog
    const byId = new Map(catalog.map((user) => [user.id, user]))
    for (const user of picker) byId.set(user.id, user)
    return [...byId.values()]
  }, [assigneeCatalogQuery.data?.users, needsUserPicker, usersPickerQuery.data])

  const previewRoles = assigneeCatalogQuery.data?.roles ?? []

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
      if (summary) clearDraft(summary.defKey)
      void queryClient.invalidateQueries({ queryKey: ['process-tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['process-instances'] })
      toast.success(t('process.startSubmitOk', { bizNo: detail.bizNo }))
      onClose()
    },
    onError: (error: Error) => toast.error(error.message || t('common.error')),
  })

  if (!summary) return null

  const applicant =
    [profile?.nickname, profile?.username || profile?.userCode]
      .filter(Boolean)
      .join(' · ') || t('common.dash')
  const appliedAt = formatDateTime(new Date().toISOString(), i18n.language)
  const formTitle = schema?.title || t('process.startFormTitle')
  const glyph = categoryGlyph(summary.category, summary.title)

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={summary.title}
      description={`${t('process.startFormVersion', { version: summary.version })} · ${t('process.startPublished')}`}
      className='max-w-270'
      bodyClassName='max-h-[min(72vh,720px)] overflow-hidden p-0'
      headerClassName='px-6 py-4'
      footerClassName='justify-between px-6 py-4'
      leading={
        <div className='flex size-9 items-center justify-center rounded-lg bg-secondary-fixed/40 text-secondary'>
          <MaterialIcon name={glyph} size={20} />
        </div>
      }
      footer={
        <>
          <span className='hidden items-center gap-1.5 font-body-sm text-foreground-muted-light sm:inline-flex'>
            <MaterialIcon
              name='cloud_done'
              size={16}
              className='text-status-success'
            />
            {t('process.startDraftSaved')}
            {draftHint ? ` · ${t('process.startDraftOk')}` : null}
          </span>
          <div className='ml-auto flex items-center gap-2.5'>
            <Button variant='outline' onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              variant='outline'
              onClick={() => {
                writeDraft(summary.defKey, { ...values, __urgency: urgency })
                setDraftHint(true)
                toast.success(t('process.startDraftOk'))
              }}
            >
              <MaterialIcon name='save' size={18} />
              {t('process.startSaveDraft')}
            </Button>
            <Button
              disabled={startMutation.isPending || detailQuery.isLoading}
              onClick={() => startMutation.mutate()}
            >
              <MaterialIcon name='send' size={18} />
              {t('process.startSubmit')}
            </Button>
          </div>
        </>
      }
    >
      <div className='grid min-h-0 grid-cols-12 overflow-hidden'>
        <div className='col-span-12 max-h-[min(72vh,720px)] space-y-6 overflow-y-auto border-b border-border-light p-6 lg:col-span-7 lg:border-r lg:border-b-0'>
          <div className='flex items-center gap-2 border-b border-border-light pb-2'>
            <MaterialIcon name='description' size={20} />
            <h3 className='font-headline-sm'>{formTitle}</h3>
            <span className='rounded bg-surface-subtle-light px-2 py-0.5 font-code-sm text-foreground-muted-light'>
              {summary.defKey}
            </span>
          </div>

          <div className='rounded-lg border border-border-light bg-surface-muted-light p-4'>
            <div className='mb-3 flex items-center gap-1.5'>
              <MaterialIcon
                name='info'
                size={16}
                className='text-foreground-muted-light'
              />
              <span className='font-label-sm text-foreground-muted-light'>
                {t('process.startSystemInfo')}
              </span>
            </div>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <MetaBlock
                label={t('process.startApplicant')}
                value={applicant}
              />
              <MetaBlock
                label={t('process.startDept')}
                value={selectedDeptLabel}
              />
              <MetaBlock
                label={t('process.startAppliedAt')}
                value={appliedAt}
                mono
              />
              <div>
                <div className='mb-1.5 font-label-sm text-foreground-muted-light'>
                  {t('process.startUrgency')}
                </div>
                <div
                  className='inline-flex rounded-lg border border-border-light bg-surface-subtle-light p-0.5'
                  role='group'
                  aria-label={t('process.startUrgency')}
                >
                  {(
                    [
                      ['NORMAL', 'process.startUrgencyNormal'],
                      ['IMPORTANT', 'process.startUrgencyImportant'],
                      ['URGENT', 'process.startUrgencyUrgent'],
                    ] as const
                  ).map(([key, labelKey]) => (
                    <button
                      key={key}
                      type='button'
                      className={cn(
                        'rounded-md px-3 py-1 font-label-sm transition-all',
                        urgency === key
                          ? 'bg-surface-light font-semibold text-secondary shadow-xs'
                          : 'text-foreground-muted-light hover:text-foreground-light'
                      )}
                      onClick={() => setUrgency(key)}
                    >
                      {t(labelKey)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {detailQuery.isLoading ? (
            <p className='font-body-sm text-foreground-muted-light'>
              {t('process.startLoadingDetail')}
            </p>
          ) : schema ? (
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              {schema.fields.map((field) => (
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
            <div className='space-y-4'>
              <div>
                <label className='mb-1.5 block font-label-md'>
                  {t('process.startFallbackTitle')}
                  <span className='ml-0.5 text-status-destructive'>*</span>
                </label>
                <Input
                  value={String(values.title ?? '')}
                  onChange={(event) =>
                    setValues((prev) => ({
                      ...prev,
                      title: event.target.value,
                    }))
                  }
                />
              </div>
              <div>
                <label className='mb-1.5 block font-label-md'>
                  {t('process.startFallbackRemark')}
                </label>
                <Textarea
                  className='min-h-24'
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
        </div>

        <div className='col-span-12 max-h-[min(72vh,720px)] overflow-y-auto bg-surface-muted-light/40 p-6 lg:col-span-5'>
          <div className='mb-5 flex items-center justify-between border-b border-border-light pb-3'>
            <div className='flex items-center gap-2'>
              <MaterialIcon
                name='timeline'
                size={20}
                className='text-secondary'
              />
              <h3 className='font-headline-sm'>
                {t('process.startFlowPreview')}
              </h3>
            </div>
            <span className='inline-flex items-center gap-1 rounded-full bg-status-info-bg-light px-2.5 py-0.5 font-label-sm text-secondary'>
              <span className='size-1.5 rounded-full bg-secondary' />
              {t('process.startRouteMatched')}
            </span>
          </div>

          <ProcessFlowPreview
            dsl={detailQuery.data?.dsl}
            emptyText={t('process.startLoadingDetail')}
            applicant={applicantIdentity}
            applicantCode={profile?.userCode || profile?.username || undefined}
            users={previewUsers}
            roles={previewRoles}
            departments={departmentsQuery.data ?? []}
            formValues={values}
            starterDepartmentId={starterDepartmentId}
          />

          <div className='mt-6 flex items-start gap-2.5 rounded-lg border border-border-light bg-surface-light p-3.5'>
            <MaterialIcon
              name='verified_user'
              size={18}
              className='mt-0.5 shrink-0 text-foreground-muted-light'
            />
            <p className='font-body-sm leading-relaxed text-foreground-muted-light'>
              {t('process.startAuditHint')}
            </p>
          </div>
        </div>
      </div>
    </Dialog>
  )
}

function MetaBlock({
  label,
  value,
  mono,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div>
      <div className='font-label-sm text-foreground-muted-light'>{label}</div>
      <div
        className={cn(
          'mt-0.5 text-foreground-light',
          mono ? 'mt-1 font-code-sm' : 'font-body-md-medium'
        )}
      >
        {value}
      </div>
    </div>
  )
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
