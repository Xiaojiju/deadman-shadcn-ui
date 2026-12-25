import type { Role, User } from '@/types/system'
import type { FlowAssigneeRole, FlowAssigneeUser } from '@/api/process'

/**
 * 将定义扫描到的审批人摘要转为流程预览用的精简 User。
 */
export function mapCatalogUsers(rows: FlowAssigneeUser[]): User[] {
  return rows.map((row) => {
    const id = String(row.id)
    return {
      id,
      code: row.userCode || id,
      name: row.nickname || row.username || row.userCode || id,
      username: row.username ?? '',
      phone: '',
      avatarFileId: row.avatarFileId ?? undefined,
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

/**
 * 将定义扫描到的审批角色摘要转为流程预览用的精简 Role。
 */
export function mapCatalogRoles(rows: FlowAssigneeRole[]): Role[] {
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
