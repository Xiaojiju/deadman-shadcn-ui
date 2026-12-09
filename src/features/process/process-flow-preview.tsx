import { useTranslation } from 'react-i18next'
import type { WorkflowDsl, WorkflowDslNode } from '@/api/process'
import type { Role, User } from '@/types/system'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/business/material-icon'
import {
  UserIdentity,
  toUserIdentity,
  type UserIdentityData,
} from '@/components/business/user-identity'

export type FlowPreviewItem =
  | {
      kind: 'node'
      code: string
      name: string
      type: string
      approveMode?: string | null
      assigneeType?: string | null
      assigneeRef?: string | null
      /** @deprecated 兼容旧调用；优先用 assigneeType + assigneeRef */
      assigneeHint?: string
    }
  | {
      kind: 'condition'
      expr: string
      /** 条件边指向的分支名 */
      branchName?: string
      defaultEdge?: boolean
    }

/**
 * 从 DSL 展开审批路径预览：网关/包含网关的每条条件边都会插入条件标记。
 */
export function buildFlowPreviewItems(dsl?: WorkflowDsl | null): FlowPreviewItem[] {
  if (!dsl?.nodes?.length) return []
  const byCode = new Map(dsl.nodes.map((node) => [node.code, node]))
  const start = dsl.nodes.find((node) => node.type === 'START') ?? dsl.nodes[0]
  const visited = new Set<string>()
  const result: FlowPreviewItem[] = []
  let current: WorkflowDslNode | undefined = start

  while (current && !visited.has(current.code)) {
    visited.add(current.code)
    result.push(nodePreviewItem(current))

    const outs = dsl.edges?.filter((edge) => edge.from === current!.code) ?? []
    const isGateway =
      current.type === 'GATEWAY' || current.type === 'INCLUSIVE'

    if (isGateway && outs.length > 0) {
      for (const edge of outs) {
        const target = byCode.get(edge.to)
        if (edge.conditionExpr?.trim()) {
          result.push({
            kind: 'condition',
            expr: edge.conditionExpr.trim(),
            branchName: target?.name || edge.to,
            defaultEdge: Boolean(edge.defaultEdge),
          })
        } else if (edge.defaultEdge) {
          result.push({
            kind: 'condition',
            expr: '默认边',
            branchName: target?.name || edge.to,
            defaultEdge: true,
          })
        }
      }
      // 线性主路径：优先默认边，否则首条出边
      const nextEdge =
        outs.find((edge) => edge.defaultEdge) ?? outs[0]
      current = nextEdge ? byCode.get(nextEdge.to) : undefined
      continue
    }

    const conditioned = outs.find((edge) => edge.conditionExpr?.trim())
    if (conditioned?.conditionExpr) {
      result.push({
        kind: 'condition',
        expr: conditioned.conditionExpr,
        branchName: byCode.get(conditioned.to)?.name,
      })
    }
    const nextEdge =
      outs.find((edge) => edge.defaultEdge) ?? conditioned ?? outs[0]
    current = nextEdge ? byCode.get(nextEdge.to) : undefined
  }

  for (const node of dsl.nodes) {
    if (visited.has(node.code)) continue
    result.push(nodePreviewItem(node))
  }
  return result
}

function nodePreviewItem(node: WorkflowDslNode): FlowPreviewItem {
  return {
    kind: 'node',
    code: node.code,
    name: node.name || node.code,
    type: node.type,
    approveMode: node.approveMode,
    assigneeType: node.assigneeType,
    assigneeRef: node.assigneeRef,
  }
}

function nodeGlyph(type: string, approveMode?: string | null) {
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
}) {
  const { t } = useTranslation()
  const items = itemsProp ?? buildFlowPreviewItems(dsl)

  if (items.length === 0) {
    return (
      <p className='font-body-sm text-foreground-muted-light'>
        {emptyText ?? t('process.startLoadingDetail')}
      </p>
    )
  }

  return (
    <div className={cn('space-y-6', className)}>
      {items.map((item, index) => {
        const isLast = index === items.length - 1
        const rail = (
          <div className='relative flex w-6 shrink-0 justify-center self-stretch'>
            {!isLast ? (
              <span
                aria-hidden
                className='absolute top-6 bottom-[-1.5rem] left-1/2 w-px -translate-x-1/2 bg-border-light'
              />
            ) : null}
            {item.kind === 'condition' ? (
              <span className='relative z-[1] flex size-6 items-center justify-center rounded-full bg-secondary-fixed text-secondary ring-4 ring-surface-muted-light/40'>
                <MaterialIcon name='call_split' size={14} />
              </span>
            ) : (
              <span
                className={cn(
                  'relative z-[1] flex size-6 items-center justify-center rounded-full ring-4 ring-surface-muted-light/40',
                  item.type === 'START'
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
                  name={nodeGlyph(item.type, item.approveMode)}
                  size={14}
                />
              </span>
            )}
          </div>
        )

        if (item.kind === 'condition') {
          return (
            <div key={`cond-${index}-${item.expr}`} className='relative flex gap-3'>
              {rail}
              <div className='min-w-0 flex-1 rounded-lg border border-secondary/20 bg-status-info-bg-light p-3'>
                <div className='mb-1 flex flex-wrap items-center justify-between gap-2'>
                  <span className='font-label-sm font-semibold text-secondary'>
                    {item.defaultEdge && item.expr === '默认边'
                      ? '默认分支'
                      : t('process.startConditionHit')}
                  </span>
                  {item.branchName ? (
                    <span className='font-label-sm text-foreground-muted-light'>
                      → {item.branchName}
                    </span>
                  ) : null}
                </div>
                <span className='inline-flex max-w-full break-all rounded bg-secondary px-2 py-0.5 font-code-sm text-on-secondary'>
                  {item.expr}
                </span>
              </div>
            </div>
          )
        }

        return (
          <div key={`${item.code}-${index}`} className='relative flex gap-3'>
            {rail}
            <div className='min-w-0 flex-1'>
              <div className='flex min-h-6 items-center justify-between gap-2'>
                <span className='font-body-md-medium'>{item.name}</span>
                {item.type === 'START' ? (
                  <span className='shrink-0 font-label-sm text-status-success'>
                    {t('process.startNodeSubmit')}
                  </span>
                ) : item.type === 'CC' ? (
                  <span className='shrink-0 font-label-sm text-foreground-muted-light'>
                    {t('process.startNodeCc')}
                  </span>
                ) : item.approveMode === 'ALL' ? (
                  <span className='shrink-0 rounded bg-status-warning-bg-light px-1.5 py-0.5 text-[11px] font-label-sm text-status-warning'>
                    {t('process.startNodeCountersign')}
                  </span>
                ) : item.type === 'END' ? (
                  <span className='shrink-0 font-label-sm text-foreground-muted-light'>
                    End
                  </span>
                ) : item.type === 'GATEWAY' || item.type === 'INCLUSIVE' ? (
                  <span className='shrink-0 rounded bg-status-info-bg-light px-1.5 py-0.5 text-[11px] font-label-sm text-secondary'>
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
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** 节点下方：发起人 / 审批人 / 角色 / 主管文案。 */
function NodeAssigneeMeta({
  item,
  applicant,
  applicantCode,
  users,
  roles,
}: {
  item: Extract<FlowPreviewItem, { kind: 'node' }>
  applicant?: UserIdentityData
  applicantCode?: string
  users: User[]
  roles: Role[]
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

  const assigneeType = (item.assigneeType || '').toUpperCase()
  const assigneeRef = item.assigneeRef?.trim() || ''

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

  if (assigneeRef) {
    const refs = parseAssigneeIds(assigneeRef)
    const resolved = refs
      .map((ref) => {
        const user = findUser(users, ref)
        return user
          ? { key: ref, user: toUserIdentity(user) }
          : { key: ref, user: { name: ref, code: ref } satisfies UserIdentityData }
      })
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

  if (item.assigneeHint) {
    return (
      <p className='mt-0.5 font-body-sm text-foreground-muted-light'>
        {item.assigneeHint}
      </p>
    )
  }

  if (item.type === 'END' || item.type === 'GATEWAY' || item.type === 'INCLUSIVE') {
    return null
  }

  return (
    <p className='mt-0.5 font-code-sm text-[11px] text-foreground-muted-light'>
      {item.code}
    </p>
  )
}
