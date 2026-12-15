export interface OrgRef {
  id: string
  code: string
  name: string
}

export interface PositionBinding {
  departmentId?: string
  positionId: string
}

export interface User {
  id: string
  code: string
  name: string
  username: string
  phone: string
  avatarUrl?: string
  avatarFileId?: string
  department: string
  departmentId?: string
  departmentIds: string[]
  positionId?: string
  positionBindings: PositionBinding[]
  jobTitle?: string
  role: string
  roleCodes: string[]
  roleNames: string[]
  protected: boolean
  enabled: boolean
  createdAt: string
  lastLoginTime?: string | null
  lastLoginIp?: string | null
}

export interface Role {
  id: string
  name: string
  code: string
  members: number
  enabled: boolean
  description: string
  permissions?: string[]
  systemBuiltin: boolean
}

export interface Department {
  id: string
  code: string
  name: string
  parentId?: string
  parent: string
  sortOrder: number
  enabled: boolean
  members: number
  managerUserId?: string | null
  manager?: OrgRef | null
  phone?: string | null
  description?: string | null
  capacity?: number | null
  createdAt?: string | null
}

export interface Position {
  id: string
  code: string
  name: string
  scope: 'department' | 'global'
  departmentId?: string
  department: string
  members: number
  sortOrder: number
  enabled: boolean
  grade?: string | null
  description?: string | null
  capacity?: number | null
  createdAt?: string | null
}

export interface BoundAccount {
  accountType: string
  accountIdentifier: string
  oauthProvider?: string
  status: number
}

export interface Profile {
  userCode: string
  username?: string
  nickname?: string
  avatarFileId?: string
  avatarUrl?: string
  phone?: string
  /** 主部门 */
  primaryDepartment?: OrgRef
  /** 所属部门列表（一人多部门时可选择发起部门） */
  departments?: OrgRef[]
  accounts?: BoundAccount[]
  status: number
  createTime?: string
  roleCodes?: string[]
  lastLoginTime?: string | null
  lastLoginIp?: string | null
}
