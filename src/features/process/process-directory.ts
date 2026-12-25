import type {
  ProcessDirectoryDepartment,
  ProcessDirectoryUser,
} from '@/api/process'
import type { Department, User } from '@/types/system'

/** 将流程选人目录用户转为选择器 User。 */
export function mapDirectoryUsers(rows: ProcessDirectoryUser[]): User[] {
  return rows.map((row) => {
    const id = String(row.id)
    const departmentIds = (row.departmentIds ?? []).map((item) => String(item))
    const departmentId = row.primaryDepartmentId
      ? String(row.primaryDepartmentId)
      : departmentIds[0]
    return {
      id,
      code: row.userCode || id,
      name: row.nickname || row.username || row.userCode || id,
      username: row.username ?? '',
      phone: '',
      avatarFileId: row.avatarFileId ?? undefined,
      department: row.primaryDepartmentName ?? '',
      departmentId,
      departmentIds,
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

/** 将流程选人目录部门转为组织树 Department。 */
export function mapDirectoryDepartments(
  rows: ProcessDirectoryDepartment[]
): Department[] {
  const names = new Map(rows.map((item) => [String(item.id), item.deptName]))
  return rows.map((item) => ({
    id: String(item.id),
    code: item.deptCode,
    name: item.deptName,
    parentId: item.parentId ? String(item.parentId) : undefined,
    parent: names.get(item.parentId ? String(item.parentId) : '') ?? '',
    sortOrder: item.sortOrder,
    enabled: item.status === 1,
    members: item.memberCount ?? 0,
  }))
}
