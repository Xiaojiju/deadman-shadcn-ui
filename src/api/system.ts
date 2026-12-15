import type {
  Department,
  Position,
  PositionBinding,
  Profile,
  Role,
  User,
} from '@/types/system'
import {
  avatarUrls,
  downloadFile,
  listPages,
  request,
  uploadAvatar,
} from '@/api/http'

interface OrgRef {
  id: string
  code: string
  name: string
}
interface Binding {
  department?: OrgRef
  position: OrgRef
}
interface UserRecord {
  id: string
  userCode: string
  username?: string
  nickname?: string
  avatarFileId?: string
  phone?: string
  primaryDepartment?: OrgRef
  departments: OrgRef[]
  positionBindings: Binding[]
  roleCodes: string[]
  status: number
  createTime: string
  lastLoginTime?: string | null
  lastLoginIp?: string | null
}
interface RoleRecord {
  id: string
  roleCode: string
  roleName: string
  description?: string
  status: number
  systemBuiltin: boolean
  userCount?: string | number
  permissionCodes?: string[]
}
interface DepartmentRecord {
  id: string
  parentId?: string | null
  deptCode: string
  deptName: string
  sortOrder: number
  status: number
  memberCount?: number
  managerUserId?: string | number | null
  manager?: OrgRef | null
  phone?: string | null
  description?: string | null
  capacity?: number | null
  createTime?: string | null
}
interface PositionRecord {
  id: string
  departmentId?: string | null
  positionCode: string
  positionName: string
  sortOrder: number
  status: number
  memberCount?: string | number
  grade?: string | null
  description?: string | null
  capacity?: number | null
  createTime?: string | null
}

function asUser(
  user: UserRecord,
  avatarUrl?: string,
  roleNames?: ReadonlyMap<string, string>
): User {
  const roleCodes = user.roleCodes ?? []
  const names = roleCodes.map((code) => roleNames?.get(code) ?? code)
  const bindings = user.positionBindings ?? []
  const primary =
    bindings.find(
      (binding) => binding.department?.id === user.primaryDepartment?.id
    ) ?? bindings[0]
  return {
    id: user.id,
    code: user.userCode,
    name: user.nickname || user.username || user.userCode,
    username: user.username ?? '',
    phone: user.phone ?? '',
    avatarUrl,
    avatarFileId: user.avatarFileId,
    department: user.primaryDepartment?.name ?? '',
    departmentId: user.primaryDepartment?.id,
    departmentIds: (user.departments ?? []).map(({ id }) => id),
    positionId: primary?.position.id,
    positionBindings: bindings.map(({ department, position }) => ({
      departmentId: department?.id,
      positionId: position.id,
    })),
    jobTitle: primary?.position.name,
    role: names[0] ?? '',
    roleCodes,
    roleNames: names,
    protected: roleCodes.includes('SUPER_ADMIN'),
    enabled: user.status === 1,
    createdAt: user.createTime,
    lastLoginTime: user.lastLoginTime,
    lastLoginIp: user.lastLoginIp,
  }
}

const roleRecords = () => request<RoleRecord[]>('/api/roles')

export const usersApi = {
  list: async (): Promise<User[]> => {
    const [records, catalog] = await Promise.all([
      listPages<UserRecord>('/api/users'),
      roleRecords().catch(() => []),
    ])
    const avatars = await avatarUrls(records.map((user) => user.avatarFileId))
    const names = new Map(catalog.map((role) => [role.roleCode, role.roleName]))
    return records.map((record) =>
      asUser(record, avatars.get(record.avatarFileId ?? ''), names)
    )
  },
  async save(user: User, existing: User | undefined, password?: string) {
    const avatarFileId =
      user.avatarUrl !== existing?.avatarUrl
        ? await uploadAvatar(user.avatarUrl)
        : user.avatarFileId && /^\d+$/.test(user.avatarFileId)
          ? user.avatarFileId
          : undefined
    const departmentChanged = user.departmentId !== existing?.departmentId
    const positionChanged = user.positionId !== existing?.positionId
    const departmentIds = [
      ...new Set([
        ...(existing?.departmentIds ?? []).filter(
          (id) => id !== existing?.departmentId
        ),
        ...(user.departmentId ? [user.departmentId] : []),
      ]),
    ].filter((id) => /^\d+$/.test(id))
    if (
      user.departmentId &&
      !/^\d+$/.test(user.departmentId)
    ) {
      throw new Error(
        '所选部门来自演示数据，不能提交。请先在「部门管理」创建真实部门后再绑定。'
      )
    }
    if (user.positionId && !/^\d+$/.test(user.positionId)) {
      throw new Error(
        '所选职位来自演示数据，不能提交。请先在「职位管理」创建真实职位后再绑定。'
      )
    }
    const positionBindings: PositionBinding[] = (
      existing?.positionBindings ?? []
    ).filter(
      (binding) =>
        binding.positionId !== existing?.positionId &&
        /^\d+$/.test(binding.positionId) &&
        (!binding.departmentId ||
          (/^\d+$/.test(binding.departmentId) &&
            departmentIds.includes(binding.departmentId)))
    )
    if (user.positionId) {
      const selected = user.positionBindings?.find(
        (binding) => binding.positionId === user.positionId
      )
      const departmentId =
        selected?.departmentId && /^\d+$/.test(selected.departmentId)
          ? selected.departmentId
          : user.departmentId && /^\d+$/.test(user.departmentId)
            ? user.departmentId
            : undefined
      positionBindings.push({
        positionId: user.positionId,
        departmentId,
      })
    }
    const primaryDepartmentId =
      user.departmentId && /^\d+$/.test(user.departmentId)
        ? user.departmentId
        : undefined
    const body = {
      nickname: user.name,
      phone: user.phone || undefined,
      avatarFileId,
      ...(!existing || departmentChanged
        ? { departmentIds, primaryDepartmentId }
        : {}),
      ...(!existing || departmentChanged || positionChanged
        ? { positionBindings }
        : {}),
    }
    if (existing) {
      return request<UserRecord>(`/api/users/${existing.id}`, 'PUT', body)
    }
    const catalog = user.role ? await roleRecords() : []
    const roleId = catalog.find((role) => role.roleName === user.role)?.id
    return request<UserRecord>('/api/users', 'POST', {
      ...body,
      username: user.username,
      password,
      roleIds: roleId ? [roleId] : undefined,
    })
  },
  async assignRoles(user: User) {
    const catalog = await roleRecords()
    const ids = (user.roleNames ?? []).map(
      (name) => catalog.find((role) => role.roleName === name)?.id
    )
    if (ids.some((id) => !id)) throw new Error('所选角色已不可用，请刷新重试。')
    await request(`/api/users/${user.id}/roles`, 'PUT', { roleIds: ids })
  },
  setEnabled: (id: string, enabled: boolean) =>
    request(`/api/users/${id}`, 'PUT', { status: enabled ? 1 : 0 }),
  remove: (id: string) => request(`/api/users/${id}`, 'DELETE'),
  resetPassword: (id: string, newPassword: string) =>
    request(`/api/users/${id}/password`, 'PUT', { newPassword }),
  exportCsv: () => downloadFile('/api/users/export', 'users.csv'),
  importCsv: (file: File) => {
    const form = new FormData()
    form.append('file', file, file.name)
    return request<UserImportResult>('/api/users/import', 'POST', form)
  },
}

export interface UserImportResult {
  success: number
  failed: number
  errors: string[]
  temporaryPassword?: string | null
}

export interface PermissionGroup {
  code: string
  label: string
  icon?: string | null
  sortOrder?: number
  visible?: boolean
  permissions: { code: string; label: string }[]
}

export const rolesApi = {
  list: async (): Promise<Role[]> => {
    const records = await roleRecords()
    return Promise.all(
      records.map(async (role) => {
        const detail = await request<RoleRecord>(`/api/roles/${role.id}`)
        return {
          id: role.id,
          name: role.roleName,
          code: role.roleCode,
          members: Number(role.userCount ?? 0),
          enabled: role.status === 1,
          description: role.description ?? '',
          permissions: detail.permissionCodes,
          systemBuiltin: role.systemBuiltin,
        }
      })
    )
  },
  permissions: () => request<PermissionGroup[]>('/api/permissions/catalog'),
  save: (role: Role, existing: boolean) =>
    request<RoleRecord>(
      existing ? `/api/roles/${role.id}/configuration` : '/api/roles',
      existing ? 'PUT' : 'POST',
      {
        roleCode: role.code,
        roleName: role.name,
        description: role.description,
        status: role.enabled === false ? 0 : 1,
        permissionCodes: role.permissions ?? [],
      }
    ),
  saveGroup: (group: {
    code: string
    label: string
    icon: string
    sortOrder: number
    visible: boolean
  }) =>
    request<PermissionGroup>(
      `/api/permissions/groups/${encodeURIComponent(group.code)}`,
      'PUT',
      {
        label: group.label,
        icon: group.icon,
        sortOrder: group.sortOrder,
        visible: group.visible,
      }
    ),
  listUsers: async (roleId: string): Promise<RoleUser[]> => {
    const rows = await request<RoleUserRecord[]>(`/api/roles/${roleId}/users`)
    const avatars = await avatarUrls(
      rows.map((row) =>
        row.avatarFileId == null ? undefined : String(row.avatarFileId)
      )
    )
    return rows.map((row) => ({
      userId: String(row.userId),
      userCode: row.userCode ?? '',
      username: row.username ?? undefined,
      nickname: row.nickname ?? '',
      avatarFileId:
        row.avatarFileId == null ? undefined : String(row.avatarFileId),
      avatarUrl: avatars.get(
        row.avatarFileId == null ? '' : String(row.avatarFileId)
      ),
      departmentName: row.departmentName ?? '',
      positionName: row.positionName ?? undefined,
      status: Number(row.status ?? 1),
      assignedAt: row.assignedAt ?? undefined,
      assignedBy: row.assignedBy ?? undefined,
    }))
  },
  addUsers: (
    roleId: string,
    body: { userIds: string[]; notify?: boolean; writeAudit?: boolean }
  ) => request(`/api/roles/${roleId}/users`, 'POST', body),
  removeUsers: (
    roleId: string,
    body: { userIds: string[]; notify?: boolean; writeAudit?: boolean }
  ) => request(`/api/roles/${roleId}/users`, 'DELETE', body),
  /** 删除自定义角色；系统内置角色由后端拒绝。 */
  remove: (id: string) => request(`/api/roles/${id}`, 'DELETE'),
}

interface RoleUserRecord {
  userId: string | number
  userCode?: string
  username?: string | null
  nickname?: string | null
  avatarFileId?: string | number | null
  departmentName?: string | null
  positionName?: string | null
  status?: number
  assignedAt?: string | null
  assignedBy?: string | null
}

export interface RoleUser {
  userId: string
  userCode: string
  username?: string
  nickname: string
  avatarFileId?: string
  avatarUrl?: string
  departmentName: string
  positionName?: string
  status: number
  assignedAt?: string
  assignedBy?: string
}

export const departmentsApi = {
  list: async (): Promise<Department[]> => {
    const records = await request<DepartmentRecord[]>('/api/departments')
    const names = new Map(records.map((item) => [item.id, item.deptName]))
    return records.map((item) => ({
      id: item.id,
      code: item.deptCode,
      name: item.deptName,
      parentId: item.parentId ?? undefined,
      parent: names.get(item.parentId ?? '') ?? '',
      sortOrder: item.sortOrder,
      enabled: item.status === 1,
      members: item.memberCount ?? 0,
      managerUserId:
        item.managerUserId == null || item.managerUserId === ''
          ? undefined
          : String(item.managerUserId),
      manager: item.manager ?? undefined,
      phone: item.phone ?? undefined,
      description: item.description ?? undefined,
      capacity: item.capacity ?? undefined,
      createdAt: item.createTime ?? undefined,
    }))
  },
  save: (item: Department, existing: boolean) => {
    const body: Record<string, unknown> = {
      parentId: item.parentId,
      deptCode: item.code,
      deptName: item.name,
      sortOrder: item.sortOrder,
      status: item.enabled === false ? 0 : 1,
      description: item.description ?? undefined,
    }
    if (existing) {
      body.managerUserId =
        item.managerUserId == null || item.managerUserId === ''
          ? 0
          : item.managerUserId
      body.phone = item.phone ?? ''
    } else {
      if (item.managerUserId) body.managerUserId = item.managerUserId
      if (item.phone) body.phone = item.phone
    }
    if (item.capacity != null) body.capacity = item.capacity
    return request<DepartmentRecord>(
      existing ? `/api/departments/${item.id}` : '/api/departments',
      existing ? 'PUT' : 'POST',
      body
    )
  },
  setEnabled: (id: string, enabled: boolean) =>
    request(`/api/departments/${id}`, 'PUT', { status: enabled ? 1 : 0 }),
  remove: (id: string) => request(`/api/departments/${id}`, 'DELETE'),
}

export const positionsApi = {
  list: async (): Promise<Position[]> => {
    const [records, departments] = await Promise.all([
      request<PositionRecord[]>('/api/positions'),
      request<DepartmentRecord[]>('/api/departments').catch(() => []),
    ])
    const names = new Map(departments.map((item) => [item.id, item.deptName]))
    return records.map((item) => ({
      id: item.id,
      code: item.positionCode,
      name: item.positionName,
      scope: item.departmentId ? 'department' : 'global',
      departmentId: item.departmentId ?? undefined,
      department: item.departmentId
        ? (names.get(item.departmentId) ?? '')
        : '全集团通用',
      members: Number(item.memberCount ?? 0),
      sortOrder: item.sortOrder,
      enabled: item.status === 1,
      grade: item.grade ?? undefined,
      description: item.description ?? undefined,
      capacity: item.capacity ?? undefined,
      createdAt: item.createTime ?? undefined,
    }))
  },
  save: (item: Position, existing: boolean) => {
    const body: Record<string, unknown> = {
      departmentId: item.departmentId,
      positionCode: item.code,
      positionName: item.name,
      sortOrder: item.sortOrder,
      status: item.enabled ? 1 : 0,
      globalScope: item.scope === 'global',
    }
    body.grade = item.grade ?? ''
    if (item.description != null) body.description = item.description
    if (item.capacity != null) body.capacity = item.capacity
    return request<PositionRecord>(
      existing ? `/api/positions/${item.id}` : '/api/positions',
      existing ? 'PUT' : 'POST',
      body
    )
  },
  setEnabled: (id: string, enabled: boolean) =>
    request(`/api/positions/${id}`, 'PUT', { status: enabled ? 1 : 0 }),
  exportCsv: () => downloadFile('/api/positions/export', 'positions.csv'),
  batchStatus: (ids: string[], enabled: boolean) =>
    request('/api/positions/batch-status', 'PUT', { ids, enabled }),
  remove: (id: string) => request(`/api/positions/${id}`, 'DELETE'),
  listUsers: async (id: string) => {
    const rows = await positionsApi.listAssignments(id)
    return rows.map((row) => row.userId)
  },
  listAssignments: async (id: string): Promise<PositionAssignment[]> => {
    const data = await request<
      PositionAssignment[] | string[] | { userIds?: string[] }
    >(`/api/positions/${id}/users`)
    if (!Array.isArray(data)) {
      return (data?.userIds ?? []).map((userId) => ({
        userId,
        dutyType: 'PRIMARY' as const,
      }))
    }
    if (data.length === 0) return []
    if (typeof data[0] === 'string') {
      return (data as string[]).map((userId) => ({
        userId,
        dutyType: 'PRIMARY' as const,
      }))
    }
    return (data as PositionAssignment[]).map((row) => ({
      ...row,
      userId: String(row.userId),
      avatarFileId:
        row.avatarFileId == null ? undefined : String(row.avatarFileId),
      dutyType: row.dutyType === 'SECONDARY' ? 'SECONDARY' : 'PRIMARY',
    }))
  },
  setUsers: (id: string, userIds: string[]) =>
    request(`/api/positions/${id}/users`, 'PUT', { userIds }),
  setAssignments: (
    id: string,
    body: {
      assignments: {
        userId: string
        dutyType: 'PRIMARY' | 'SECONDARY'
        effectiveAt?: string | null
      }[]
      notify?: boolean
      writeAudit?: boolean
    }
  ) => request(`/api/positions/${id}/users`, 'PUT', body),
}

export interface PositionAssignment {
  userId: string
  userCode?: string
  nickname?: string
  avatarFileId?: string
  departmentName?: string
  dutyType: 'PRIMARY' | 'SECONDARY'
  effectiveAt?: string | null
  assignedAt?: string | null
}

export const profileApi = {
  async get() {
    const profile = await request<Profile>('/api/users/me')
    const avatars = await avatarUrls([profile.avatarFileId])
    return { ...profile, avatarUrl: avatars.get(profile.avatarFileId ?? '') }
  },
  async update(nickname: string, avatar?: string) {
    const avatarFileId = await uploadAvatar(avatar)
    return request('/api/users/me', 'PUT', { nickname, avatarFileId })
  },
  changePassword: (oldPassword: string, newPassword: string) =>
    request('/api/auth/password', 'PUT', { oldPassword, newPassword }),
}
