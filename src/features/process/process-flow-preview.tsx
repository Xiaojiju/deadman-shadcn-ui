import { useMemo } from 'react'
import type { Department, Role, User } from '@/types/system'
import { useTranslation } from 'react-i18next'
import type { WorkflowDsl } from '@/api/process'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/business/material-icon'
import { UserIdentity } from '@/components/business/user-identity'
import {
  toUserIdentity,
  type UserIdentityData,
} from '@/components/business/user-identity-data'
import {
  buildFlowPreviewItems,
  type FlowPreviewItem,
  type FlowPreviewResolveOptions,
} from '@/features/process/process-flow-preview-data'

function nodeGlyph(
  type: string,
  approveMode?: string | null,
  skipped?: boolean
) {
  if (skipped) return 'skip_next'
  if (type === 'START') return 'person'
  if (type === 'END') return 'flag'
  if (type === 'GATEWAY' || type === 'INCLUSIVE') return 'call_split'
  if (type === 'PARALLEL') return 'groups'
  if (type === 'JOIN') return 'merge'
  if (type === 'SERVICE') return 'webhook'
  if (type === 'CC') return 'forward_to_inbox'
  if (approveMode === 'ALL') return 'groups'
  return 'supervisor_account'
}

function parseAssigneeIds(value?: string | null) {
  if (!value?.trim()) return [] as string[]
  return value
    .split(/[,，\s]+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function findUser(users: User[], ref: string) {
  return (
    users.find((user) => user.id === ref) ??
    users.find((user) => user.code === ref) ??
    users.find((user) => user.username === ref)
  )
}

type IndexedPreviewItem = { item: FlowPreviewItem; index: number }

type PreviewGroup =
  | { kind: 'main'; item: FlowPreviewItem; index: number }
  | {
      kind: 'gateway'
      arms: {
        branchIndex: number
        matched: boolean
        items: IndexedPreviewItem[]
      }[]
    }

/** 把网关子节点收成缩进分支，主轴只保留网关本身和汇合后的节点。 */
function groupPreviewItems(items: FlowPreviewItem[]): PreviewGroup[] {
  const groups: PreviewGroup[] = []
  let index = 0
  while (index < items.length) {
    const item = items[index]
    if (!item.branch) {
      groups.push({ kind: 'main', item, index })
      index += 1
      continue
    }
    const arms: Extract<PreviewGroup, { kind: 'gateway' }>['arms'] = []
    while (index < items.length && items[index].branch) {
      const branchIndex = items[index].branchIndex ?? 0
      const armItems: IndexedPreviewItem[] = []
      while (
        index < items.length &&
        items[index].branch &&
        (items[index].branchIndex ?? 0) === branchIndex
      ) {
        armItems.push({ item: items[index], index })
        index += 1
      }
      const condition = armItems.find(
        (entry) => entry.item.kind === 'condition'
      )
      const matched =
        condition?.item.kind === 'condition'
          ? condition.item.matched !== false
          : armItems.some(
              (entry) => entry.item.kind === 'node' && !entry.item.inactive
            )
      arms.push({ branchIndex, matched, items: armItems })
    }
    groups.push({ kind: 'gateway', arms })
  }
  return groups
}

function gatewayArmClass(matched: boolean) {
  return cn(
    'space-y-3 border-l-2 py-0.5 pl-3',
    matched
      ? 'border-secondary/70'
      : 'border-dashed border-border-light opacity-80'
  )
}

/**
 * 审批流程节点时间线预览（与发起申请模态一致的左右分栏时间线）。
 */
export function ProcessFlowPreview({
  dsl,
  items: itemsProp,
  emptyText,
  className,
  applicantCode,
  applicant,
  users = [],
  roles = [],
  departments = [],
  formValues,
  starterDepartmentId,
  variant = 'default',
  formTitle,
  startPhase = 'upcoming',
}: {
  dsl?: WorkflowDsl | null
  items?: FlowPreviewItem[]
  emptyText?: string
  className?: string
  /** 发起人编码，用于 START 节点副文案（无 applicant 时回退） */
  applicantCode?: string
  /** 发起人身份，优先用 UserIdentity 展示 */
  applicant?: UserIdentityData
  /** 用于把 assigneeRef 用户 ID 解析成 UserIdentity */
  users?: User[]
  /** 用于把 ROLE 类型的 assigneeRef 解析成角色名 */
  roles?: Role[]
  departments?: Department[]
  /** 当前发起表单值，驱动网关分支与主管解析 */
  formValues?: Record<string, unknown>
  starterDepartmentId?: string | null
  /** start：发起申请模态的点状时间线 */
  variant?: 'default' | 'start'
  /** 发起预览 START 节点说明里的表单标题 */
  formTitle?: string
  /** upcoming：发起前预览；view：查看已关联流程模型 */
  startPhase?: 'upcoming' | 'view'
}) {
  const { t } = useTranslation()
  const resolveOptions = useMemo<FlowPreviewResolveOptions>(
    () => ({
      formValues,
      departments,
      users,
      starterDepartmentId,
    }),
    [formValues, departments, users, starterDepartmentId]
  )
  const items = itemsProp ?? buildFlowPreviewItems(dsl, resolveOptions)

  if (items.length === 0) {
    return (
      <p className='font-body-sm text-foreground-muted-light'>
        {emptyText ?? t('process.startLoadingDetail')}
      </p>
    )
  }

  if (variant === 'start') {
    return (
      <StartFlowTimeline
        items={items}
        className={className}
        applicant={applicant}
        applicantCode={applicantCode}
        users={users}
        roles={roles}
        departments={departments}
        formTitle={formTitle}
        startPhase={startPhase}
      />
    )
  }

  return (
    <div className={cn('space-y-6', className)}>
      {(() => {
        const renderDefaultItem = (
          item: FlowPreviewItem,
          index: number,
          onMainAxis: boolean
        ) => {
          const isLast = index === items.length - 1
          const skipped = item.kind === 'node' && item.skipped
          const inactive = item.kind === 'node' && item.inactive
          const rail = !onMainAxis ? null : (
            <div className='relative flex w-6 shrink-0 justify-center self-stretch'>
              {!isLast ? (
                <span
                  aria-hidden
                  className='absolute top-6 bottom-[-1.5rem] left-1/2 w-px -translate-x-1/2 bg-border-light'
                />
              ) : null}
              {item.kind === 'condition' ? (
                <span
                  className={cn(
                    'relative z-1 flex size-6 items-center justify-center rounded-full ring-4 ring-surface-muted-light/40',
                    item.matched
                      ? 'bg-secondary-fixed text-secondary'
                      : 'bg-surface-subtle-light text-foreground-muted-light'
                  )}
                >
                  <MaterialIcon name='call_split' size={14} />
                </span>
              ) : (
                <span
                  className={cn(
                    'relative z-1 flex size-6 items-center justify-center rounded-full ring-4 ring-surface-muted-light/40',
                    skipped
                      ? 'border border-dashed border-outline-variant bg-surface-subtle-light text-foreground-muted-light'
                      : item.type === 'START'
                        ? 'bg-primary text-on-primary'
                        : item.type === 'GATEWAY' || item.type === 'INCLUSIVE'
                          ? 'bg-secondary-fixed text-secondary'
                          : item.type === 'CC'
                            ? 'border border-border-light bg-surface-subtle-light text-foreground-muted-light'
                            : item.type === 'END'
                              ? 'border border-border-light bg-surface-subtle-light text-foreground-muted-light'
                              : 'border border-border-light bg-surface-subtle-light text-foreground-light'
                  )}
                >
                  <MaterialIcon
                    name={nodeGlyph(item.type, item.approveMode, skipped)}
                    size={14}
                  />
                </span>
              )}
            </div>
          )

          if (item.kind === 'condition') {
            return (
              <div
                key={`cond-${index}-${item.expr}`}
                className={cn(
                  'relative flex gap-3',
                  item.matched === false && 'opacity-45'
                )}
              >
                {rail}
                <div
                  className={cn(
                    'min-w-0 flex-1 rounded-lg border p-3',
                    item.matched
                      ? 'border-secondary/20 bg-status-info-bg-light'
                      : 'border-border-light bg-surface-subtle-light'
                  )}
                >
                  <div className='mb-1 flex flex-wrap items-center justify-between gap-2'>
                    <span
                      className={cn(
                        'font-label-sm font-semibold',
                        item.matched
                          ? 'text-secondary'
                          : 'text-foreground-muted-light'
                      )}
                    >
                      {item.defaultEdge && item.expr === '默认边'
                        ? '默认分支'
                        : item.matched
                          ? t('process.startConditionHit')
                          : t('process.startConditionMiss')}
                    </span>
                    {item.branchName ? (
                      <span className='font-label-sm text-foreground-muted-light'>
                        → {item.branchName}
                      </span>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      'inline-flex max-w-full rounded px-2 py-0.5 font-code-sm break-all',
                      item.matched
                        ? 'bg-secondary text-on-secondary'
                        : 'bg-surface-container text-foreground-muted-light'
                    )}
                  >
                    {item.expr}
                  </span>
                </div>
              </div>
            )
          }

          return (
            <div
              key={`${item.code}-${index}`}
              className={cn(
                'relative flex gap-3',
                (skipped || inactive) && 'opacity-70'
              )}
            >
              {rail}
              <div className='min-w-0 flex-1'>
                <div className='flex min-h-6 items-center justify-between gap-2'>
                  <span
                    className={cn(
                      'font-body-md-medium',
                      skipped && 'text-foreground-muted-light line-through'
                    )}
                  >
                    {item.name}
                  </span>
                  {skipped ? (
                    <span className='shrink-0 rounded bg-surface-subtle-light px-1.5 py-0.5 font-label-sm text-[11px] text-foreground-muted-light'>
                      {t('process.startNodeSkipped')}
                    </span>
                  ) : item.type === 'START' ? (
                    <span className='shrink-0 font-label-sm text-status-success'>
                      {t('process.startNodeSubmit')}
                    </span>
                  ) : item.type === 'CC' ? (
                    <span className='shrink-0 font-label-sm text-foreground-muted-light'>
                      {t('process.startNodeCc')}
                    </span>
                  ) : item.approveMode === 'ALL' ? (
                    <span className='shrink-0 rounded bg-status-warning-bg-light px-1.5 py-0.5 font-label-sm text-[11px] text-status-warning'>
                      {t('process.startNodeCountersign')}
                    </span>
                  ) : item.type === 'END' ? (
                    <span className='shrink-0 font-label-sm text-foreground-muted-light'>
                      End
                    </span>
                  ) : item.type === 'GATEWAY' || item.type === 'INCLUSIVE' ? (
                    <span className='shrink-0 rounded bg-status-info-bg-light px-1.5 py-0.5 font-label-sm text-[11px] text-secondary'>
                      {item.type === 'INCLUSIVE' ? '包含' : '互斥'}
                    </span>
                  ) : (
                    <span className='shrink-0 font-label-sm text-foreground-muted-light'>
                      {t('process.startNodeAuto')}
                    </span>
                  )}
                </div>
                <NodeAssigneeMeta
                  item={item}
                  applicant={applicant}
                  applicantCode={applicantCode}
                  users={users}
                  roles={roles}
                  departments={departments}
                />
              </div>
            </div>
          )
        }

        return groupPreviewItems(items).map((group, groupIndex) => {
          if (group.kind === 'gateway') {
            return (
              <div key={`gateway-${groupIndex}`} className='space-y-3'>
                {group.arms.map((arm) => (
                  <div
                    key={`arm-${arm.branchIndex}`}
                    className={gatewayArmClass(arm.matched)}
                  >
                    <p className='font-label-sm text-foreground-muted-light'>
                      {t('process.startGatewayBranch')} {arm.branchIndex + 1}
                    </p>
                    {arm.items.map(({ item: armItem, index: armIndex }) =>
                      renderDefaultItem(armItem, armIndex, false)
                    )}
                  </div>
                ))}
              </div>
            )
          }
          return renderDefaultItem(group.item, group.index, true)
        })
      })()}
    </div>
  )
}

/** 发起申请模态使用的点状时间线，对齐设计稿右侧预览。 */
function StartFlowTimeline({
  items,
  className,
  applicant,
  applicantCode,
  users,
  roles,
  departments,
  formTitle,
  startPhase = 'upcoming',
}: {
  items: FlowPreviewItem[]
  className?: string
  applicant?: UserIdentityData
  applicantCode?: string
  users: User[]
  roles: Role[]
  departments: Department[]
  formTitle?: string
  startPhase?: 'upcoming' | 'view'
}) {
  const { t } = useTranslation()
  return (
    <div className={cn('relative space-y-6 pl-6', className)}>
      <span
        aria-hidden
        className='absolute top-2 bottom-2 left-[7px] w-px bg-border-light'
      />
      {(() => {
        const renderStartItem = (
          item: FlowPreviewItem,
          index: number,
          onMainAxis: boolean
        ) => {
          if (item.kind === 'condition') {
            return (
              <div
                key={`cond-${index}-${item.expr}`}
                className={cn(
                  'relative',
                  item.matched === false && 'opacity-45'
                )}
              >
                {onMainAxis ? (
                  <span
                    className={cn(
                      'absolute top-1 -left-6 flex size-4 items-center justify-center rounded-full border bg-surface-light',
                      item.matched ? 'border-secondary' : 'border-border-light'
                    )}
                  >
                    <span
                      className={cn(
                        'size-2 rounded-full',
                        item.matched ? 'bg-secondary' : 'bg-outline-variant'
                      )}
                    />
                  </span>
                ) : null}
                <div className='flex items-center justify-between gap-2'>
                  <span className='truncate text-[13px] font-medium text-foreground-muted-light'>
                    {item.branchName || t('process.startConditionHit')}
                  </span>
                  <span className='shrink-0 text-[11px] text-foreground-muted-light'>
                    {item.matched
                      ? t('process.startConditionHit')
                      : t('process.startConditionMiss')}
                  </span>
                </div>
                <div className='mt-2 rounded-lg border border-border-light bg-surface-muted-light/70 px-3 py-2 text-xs leading-relaxed text-foreground-muted-light'>
                  {item.expr}
                </div>
              </div>
            )
          }

          const viewing = startPhase === 'view'
          const current = item.type === 'START' && !viewing
          const started = item.type === 'START' && viewing
          const skipped = Boolean(item.skipped)
          const inactive = Boolean(item.inactive)
          const assignee = startAssigneeText(
            item,
            applicant,
            applicantCode,
            users,
            roles,
            departments,
            t
          )
          const sla =
            item.slaHours != null && Number(item.slaHours) > 0
              ? t('process.startNodeSla', { hours: formatHours(item.slaHours) })
              : item.type === 'SERVICE'
                ? t('process.startNodeAutoExec')
                : ''
          const right = current
            ? t('process.startNodeCurrent')
            : [assignee, sla].filter(Boolean).join(' · ')
          const hint = current
            ? t('process.startSubmitFormHint', {
                title: formTitle || item.name,
              })
            : skipped
              ? item.skipReason || t('process.startNodeSkippedHint')
              : undefined

          return (
            <div
              key={`${item.code}-${index}`}
              className={cn('relative', (skipped || inactive) && 'opacity-70')}
            >
              {onMainAxis ? (
                <span
                  className={cn(
                    'absolute top-1 -left-6 flex size-4 items-center justify-center rounded-full border bg-surface-light',
                    current || started
                      ? 'border-foreground-light'
                      : 'border-border-light'
                  )}
                >
                  <span
                    className={cn(
                      'size-2 rounded-full',
                      current || started
                        ? 'bg-foreground-light'
                        : 'bg-outline-variant'
                    )}
                  />
                </span>
              ) : null}
              <div className='flex items-center justify-between gap-2'>
                <div className='flex min-w-0 items-center gap-2'>
                  <span
                    className={cn(
                      'truncate text-[13px]',
                      current || started
                        ? 'font-semibold text-foreground-light'
                        : 'font-medium text-foreground-muted-light'
                    )}
                  >
                    {(current || started) && applicant?.name
                      ? `${applicant.name} · ${item.name}`
                      : item.name}
                  </span>
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center rounded border border-border-light/80 bg-surface-subtle-light px-2 py-0.5 text-[11px] font-medium',
                      current || started
                        ? 'text-foreground-light'
                        : 'text-foreground-muted-light'
                    )}
                  >
                    {skipped
                      ? t('process.startNodeSkipped')
                      : current
                        ? t('process.startNodeUpcoming')
                        : started
                          ? t('process.startNodeStarted')
                          : t('process.startNodePending')}
                  </span>
                </div>
                {right ? (
                  <span className='shrink-0 text-[11px] text-foreground-muted-light'>
                    {right}
                  </span>
                ) : null}
              </div>
              {hint ? (
                current || started || skipped ? (
                  <p className='mt-1.5 text-xs leading-relaxed text-foreground-muted-light'>
                    {hint}
                  </p>
                ) : (
                  <div className='mt-2 rounded-lg border border-border-light bg-surface-muted-light/70 px-3 py-2 text-xs leading-relaxed text-foreground-muted-light'>
                    {hint}
                  </div>
                )
              ) : null}
            </div>
          )
        }

        return groupPreviewItems(items).map((group, groupIndex) => {
          if (group.kind === 'gateway') {
            return (
              <div key={`gateway-${groupIndex}`} className='relative space-y-3'>
                {group.arms.map((arm) => (
                  <div
                    key={`arm-${arm.branchIndex}`}
                    className={gatewayArmClass(arm.matched)}
                  >
                    <p className='text-[11px] font-medium tracking-wide text-foreground-muted-light'>
                      {t('process.startGatewayBranch')} {arm.branchIndex + 1}
                    </p>
                    {arm.items.map(({ item: armItem, index: armIndex }) =>
                      renderStartItem(armItem, armIndex, false)
                    )}
                  </div>
                ))}
              </div>
            )
          }
          return renderStartItem(group.item, group.index, true)
        })
      })()}
    </div>
  )
}

function startAssigneeText(
  item: Extract<FlowPreviewItem, { kind: 'node' }>,
  applicant: UserIdentityData | undefined,
  applicantCode: string | undefined,
  users: User[],
  roles: Role[],
  departments: Department[],
  t: (key: string) => string
) {
  if (item.type === 'START') {
    return applicant?.name || applicantCode || ''
  }
  const assigneeType = (item.assigneeType || '').toUpperCase()
  const assigneeRef = item.assigneeRef?.trim() || ''
  const resolvedIds =
    item.resolvedUserIds && item.resolvedUserIds.length > 0
      ? item.resolvedUserIds
      : assigneeType === 'USER'
        ? parseAssigneeIds(assigneeRef)
        : []
  if (resolvedIds.length > 0) {
    const names = resolvedIds.map((ref) => {
      const identity = resolveIdentity(ref, users, departments)
      if (!identity.name || identity.name === ref) {
        return t('process.startNodeAssigneePending')
      }
      return identity.name
    })
    return [...new Set(names)].join('、')
  }
  if (assigneeType === 'ROLE' && assigneeRef) {
    const role =
      roles.find((itemRole) => itemRole.code === assigneeRef) ??
      roles.find((itemRole) => itemRole.id === assigneeRef)
    return role?.name || assigneeRef
  }
  if (assigneeType === 'MANAGER' || assigneeRef === 'STARTER') {
    return t('copy.assignee.manager')
  }
  return ''
}

function formatHours(value: number) {
  const hours = Number(value)
  if (!Number.isFinite(hours)) return String(value)
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1)
}

/** 优先用用户列表，其次用部门主管 OrgRef，拼出展示身份。 */
function resolveIdentity(
  ref: string,
  users: User[],
  departments: Department[]
): UserIdentityData {
  const user = findUser(users, ref)
  if (user) return toUserIdentity(user)
  const manager = departments.find(
    (dept) =>
      String(dept.managerUserId ?? '') === ref ||
      String(dept.manager?.id ?? '') === ref
  )?.manager
  if (manager) {
    return {
      name: manager.name,
      code: manager.code || ref,
    }
  }
  return { name: ref, code: ref }
}

/** 节点下方：发起人 / 审批人 / 角色 / 主管文案。 */
function NodeAssigneeMeta({
  item,
  applicant,
  applicantCode,
  users,
  roles,
  departments,
}: {
  item: Extract<FlowPreviewItem, { kind: 'node' }>
  applicant?: UserIdentityData
  applicantCode?: string
  users: User[]
  roles: Role[]
  departments: Department[]
}) {
  const { t } = useTranslation()

  if (item.type === 'START') {
    if (applicant) {
      return (
        <div className='mt-1.5'>
          <p className='mb-1 font-label-sm text-foreground-muted-light'>
            {t('process.startApplicant')}
          </p>
          <UserIdentity
            size='sm'
            user={applicant}
            showDepartment={false}
            showPosition={false}
            showUsername
          />
        </div>
      )
    }
    if (applicantCode) {
      return (
        <p className='mt-0.5 font-body-sm text-foreground-muted-light'>
          {t('process.startApplicant')}{' '}
          <span className='font-code-sm text-foreground-light'>
            {applicantCode}
          </span>
        </p>
      )
    }
  }

  if (item.skipped) {
    return (
      <p className='mt-1.5 inline-flex items-center gap-1 font-label-sm text-foreground-muted-light'>
        <MaterialIcon name='skip_next' size={14} />
        {item.skipReason || t('process.startNodeSkippedHint')}
      </p>
    )
  }

  const assigneeType = (item.assigneeType || '').toUpperCase()
  const assigneeRef = item.assigneeRef?.trim() || ''
  const resolvedIds =
    item.resolvedUserIds && item.resolvedUserIds.length > 0
      ? item.resolvedUserIds
      : assigneeType === 'USER'
        ? parseAssigneeIds(assigneeRef)
        : []

  if (
    (assigneeType === 'MANAGER' || assigneeRef === 'STARTER') &&
    resolvedIds.length > 0
  ) {
    return (
      <div className='mt-1.5 flex flex-col gap-1.5'>
        <p className='inline-flex items-center gap-1 font-label-sm text-foreground-muted-light'>
          <MaterialIcon name='supervisor_account' size={14} />
          {t('copy.assignee.manager')}
        </p>
        {resolvedIds.map((ref) => {
          const identity = resolveIdentity(ref, users, departments)
          return (
            <UserIdentity
              key={ref}
              size='sm'
              user={identity}
              showDepartment={Boolean(identity.department)}
              showPosition={false}
              className='rounded-md border border-border-light/50 bg-surface-container-lowest/70 px-1.5 py-1'
            />
          )
        })}
      </div>
    )
  }

  if (assigneeType === 'MANAGER' || assigneeRef === 'STARTER') {
    return (
      <p className='mt-1.5 inline-flex items-center gap-1 font-label-sm text-foreground-muted-light'>
        <MaterialIcon name='supervisor_account' size={14} />
        {t('copy.assignee.manager')}
      </p>
    )
  }

  if (assigneeType === 'ROLE' && assigneeRef) {
    const role =
      roles.find((itemRole) => itemRole.code === assigneeRef) ??
      roles.find((itemRole) => itemRole.id === assigneeRef)
    return (
      <p className='mt-1.5 inline-flex items-center gap-1 font-label-sm text-foreground-muted-light'>
        <MaterialIcon name='badge' size={14} />
        {role?.name || assigneeRef}
      </p>
    )
  }

  if (resolvedIds.length > 0 || assigneeRef) {
    const refs =
      resolvedIds.length > 0 ? resolvedIds : parseAssigneeIds(assigneeRef)
    const resolved = refs.map((ref) => ({
      key: ref,
      user: resolveIdentity(ref, users, departments),
    }))
    if (resolved.length > 0) {
      return (
        <div className='mt-1.5 flex flex-col gap-1.5'>
          {resolved.map((entry) => (
            <UserIdentity
              key={entry.key}
              size='sm'
              user={entry.user}
              showDepartment={Boolean(entry.user.department)}
              showPosition={false}
              className='rounded-md border border-border-light/50 bg-surface-container-lowest/70 px-1.5 py-1'
            />
          ))}
        </div>
      )
    }
  }

  if (
    item.type === 'END' ||
    item.type === 'GATEWAY' ||
    item.type === 'INCLUSIVE'
  ) {
    return null
  }

  return (
    <p className='mt-0.5 font-code-sm text-[11px] text-foreground-muted-light'>
      {item.code}
    </p>
  )
}
