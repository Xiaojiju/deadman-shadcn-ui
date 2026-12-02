import type { Department, Position, Role, User } from '@/types/system'

export const SEED_USERS: User[] = [
  {
    id: 'u-super',
    code: 'EMP-000001',
    name: '系统管理员',
    username: 'superadmin',
    phone: '13800000001',
    department: '基础架构部',
    departmentId: 'd-infra',
    departmentIds: ['d-infra'],
    positionId: 'p-arch',
    positionBindings: [{ departmentId: 'd-infra', positionId: 'p-arch' }],
    jobTitle: '平台架构师',
    role: 'SUPER_ADMIN',
    roleCodes: ['SUPER_ADMIN'],
    roleNames: ['SUPER_ADMIN'],
    protected: true,
    enabled: true,
    createdAt: '2024-01-08T10:00:00+08:00',
    lastLoginTime: '2026-11-26T09:12:00+08:00',
    lastLoginIp: '10.12.0.18',
  },
  {
    id: 'u-chen',
    code: 'EMP-2024098',
    name: '李晨阳',
    username: 'chenyang.li',
    phone: '13912345678',
    department: '基础架构部 / 容器平台组',
    departmentId: 'd-container',
    departmentIds: ['d-container'],
    positionId: 'p-dev-lead',
    positionBindings: [
      { departmentId: 'd-container', positionId: 'p-dev-lead' },
    ],
    jobTitle: '研发架构师',
    role: 'DEV_LEAD',
    roleCodes: ['DEV_LEAD', 'SYS_ADMIN'],
    roleNames: ['DEV_LEAD', 'SYS_ADMIN'],
    protected: false,
    enabled: true,
    createdAt: '2024-09-12T11:20:00+08:00',
    lastLoginTime: '2026-11-25T18:40:00+08:00',
    lastLoginIp: '10.12.0.45',
  },
  {
    id: 'u-zhao',
    code: 'EMP-2024112',
    name: '赵铭轩',
    username: 'mingxuan.zhao',
    phone: '13700001122',
    department: 'SRE 运维中心',
    departmentId: 'd-sre',
    departmentIds: ['d-sre'],
    positionId: 'p-sre',
    positionBindings: [{ departmentId: 'd-sre', positionId: 'p-sre' }],
    jobTitle: '高级运维工程师',
    role: 'OPS_AUDIT',
    roleCodes: ['OPS_AUDIT'],
    roleNames: ['OPS_AUDIT'],
    protected: false,
    enabled: true,
    createdAt: '2024-10-02T09:00:00+08:00',
    lastLoginTime: '2026-11-24T16:02:00+08:00',
    lastLoginIp: '10.8.1.9',
  },
  {
    id: 'u-wang',
    code: 'EMP-2024201',
    name: '王思齐',
    username: 'siqi.wang',
    phone: '13600003344',
    department: '数据平台部',
    departmentId: 'd-data',
    departmentIds: ['d-data'],
    positionId: 'p-data',
    positionBindings: [{ departmentId: 'd-data', positionId: 'p-data' }],
    jobTitle: '数据治理专员',
    role: 'DICT_EDITOR',
    roleCodes: ['DICT_EDITOR'],
    roleNames: ['DICT_EDITOR'],
    protected: false,
    enabled: false,
    createdAt: '2025-01-15T14:30:00+08:00',
    lastLoginTime: null,
    lastLoginIp: null,
  },
]

export const SEED_DEPARTMENTS: Department[] = [
  {
    id: 'd-root',
    code: 'ORG_ROOT',
    name: '集团总部',
    parent: '',
    sortOrder: 0,
    enabled: true,
    members: 1280,
    description: '企业根组织节点',
    capacity: 2000,
  },
  {
    id: 'd-infra',
    code: 'DEV_000',
    name: '研发中心',
    parentId: 'd-root',
    parent: '集团总部',
    sortOrder: 10,
    enabled: true,
    members: 186,
    managerUserId: 'u-super',
    phone: '010-88880001',
    description: '产研与平台工程',
    capacity: 220,
  },
  {
    id: 'd-container',
    code: 'DEV_CNTR',
    name: '容器平台组',
    parentId: 'd-infra',
    parent: '研发中心',
    sortOrder: 20,
    enabled: true,
    members: 28,
    managerUserId: 'u-chen',
    description: '容器与多云平台',
    capacity: 40,
  },
  {
    id: 'd-sre',
    code: 'OPS_SRE',
    name: 'SRE 运维中心',
    parentId: 'd-root',
    parent: '集团总部',
    sortOrder: 30,
    enabled: true,
    members: 42,
    description: '稳定性与应急响应',
    capacity: 60,
  },
  {
    id: 'd-data',
    code: 'DATA_PLT',
    name: '数据平台部',
    parentId: 'd-root',
    parent: '集团总部',
    sortOrder: 40,
    enabled: true,
    members: 36,
    description: '数据资产与字典治理',
    capacity: 50,
  },
]

export const SEED_POSITIONS: Position[] = [
  {
    id: 'p-arch',
    code: 'POS_ARCH',
    name: '平台架构师',
    scope: 'department',
    departmentId: 'd-infra',
    department: '研发中心',
    members: 3,
    sortOrder: 1,
    enabled: true,
    grade: 'P7',
    description: '平台架构与技术决策',
    capacity: 5,
  },
  {
    id: 'p-dev-lead',
    code: 'POS_DEV_LEAD',
    name: '研发架构师',
    scope: 'department',
    departmentId: 'd-container',
    department: '容器平台组',
    members: 4,
    sortOrder: 2,
    enabled: true,
    grade: 'P6',
    capacity: 6,
  },
  {
    id: 'p-sre',
    code: 'POS_SRE',
    name: '高级运维工程师',
    scope: 'department',
    departmentId: 'd-sre',
    department: 'SRE 运维中心',
    members: 8,
    sortOrder: 3,
    enabled: true,
    grade: 'P5',
    capacity: 12,
  },
  {
    id: 'p-data',
    code: 'POS_DATA',
    name: '数据治理专员',
    scope: 'global',
    department: '全局',
    members: 6,
    sortOrder: 4,
    enabled: true,
    grade: 'P4',
    capacity: 10,
  },
]

export const SEED_ROLES: Role[] = [
  {
    id: 'r-super',
    name: '超级管理员',
    code: 'SUPER_ADMIN',
    members: 1,
    enabled: true,
    description: '系统保护角色，覆盖全部管理能力。',
    permissions: ['*'],
    systemBuiltin: true,
  },
  {
    id: 'r-sys',
    name: '系统管理员',
    code: 'SYS_ADMIN',
    members: 6,
    enabled: true,
    description: '组织、用户、角色与字典日常运维。',
    permissions: ['system:*'],
    systemBuiltin: true,
  },
  {
    id: 'r-dev',
    name: '研发负责人',
    code: 'DEV_LEAD',
    members: 18,
    enabled: true,
    description: '研发域用户与流程审批权限。',
    permissions: ['system:users:read', 'process:*'],
    systemBuiltin: false,
  },
  {
    id: 'r-ops',
    name: '运维安全审计员',
    code: 'OPS_AUDIT',
    members: 5,
    enabled: true,
    description: '审计日志与安全策略只读/复核。',
    permissions: ['system:audit:*'],
    systemBuiltin: false,
  },
]

export type OverviewTodo = {
  id: string
  tone: 'urgent' | 'review' | 'confirm' | 'normal'
  tag: string
  title: string
  desc: string
  meta: string
  icon: string
  secondaryAction: string
  primaryAction: string
}

export const SEED_OVERVIEW_TODOS: OverviewTodo[] = [
  {
    id: 't1',
    tone: 'urgent',
    tag: '紧急 / 待审批',
    title: '新入职用户账号激活审核',
    desc: '来自企业微信/人力系统自动同步，6 位产研新员工已通过入职流程，等待分配组织部门与预设角色',
    meta: '提报于 25 分钟前 · 申请人：hr_admin (人力总监)',
    icon: 'person_add',
    secondaryAction: '快速查看',
    primaryAction: '立即审批',
  },
  {
    id: 't2',
    tone: 'review',
    tag: '待复核',
    title: '安全策略基线定期复核',
    desc: '第二季度访问权限矩阵合规复核，包含 8 个角色授权范围及非受信外网 IP 访问白名单排查',
    meta: '提报于 今天 08:30 · 申请人：sec_officer',
    icon: 'verified_user',
    secondaryAction: '基线明细',
    primaryAction: '开始复核',
  },
  {
    id: 't3',
    tone: 'confirm',
    tag: '待确认',
    title: '数据字典敏感枚举变更申请',
    desc: 'sys_user_sex / sys_id_type 字典项排序权重调整，等待字典委员会确认后发布',
    meta: '提报于昨天 17:40 · 申请人：devops_sec',
    icon: 'menu_book',
    secondaryAction: '对比差异',
    primaryAction: '同意变更',
  },
  {
    id: 't4',
    tone: 'normal',
    tag: '常规',
    title: '站内全局公告广播发布审核',
    desc: '季度运维窗口公告待终审，需确认触达范围与联动通道后准予发布',
    meta: '提报于昨天 11:20 · 申请人：ops_lead',
    icon: 'campaign',
    secondaryAction: '预览内容',
    primaryAction: '准予发布',
  },
]

export type OverviewAudit = {
  id: string
  module: string
  operator: string
  detail: string
  ip: string
  time: string
  status: string
  icon: string
}

export const SEED_OVERVIEW_AUDITS: OverviewAudit[] = [
  {
    id: 'a1',
    module: '身份认证 / 登入',
    operator: 'admin (超级管理员)',
    detail: '控制台密码比对通过，颁发 JWT 令牌',
    ip: '192.168.1.108',
    time: '09:24:12',
    status: '成功',
    icon: 'login',
  },
  {
    id: 'a2',
    module: '权限变更 / 策略更新',
    operator: 'admin (超级管理员)',
    detail: '更新角色 [安全合规专员] 的权限矩阵 (授权 3 项接口)',
    ip: '192.168.1.108',
    time: '昨天 17:40',
    status: '安全审计',
    icon: 'security',
  },
  {
    id: 'a3',
    module: '数据字典 / 枚举维护',
    operator: 'devops_sec (运维工程师)',
    detail: '追加系统字典项 [sys_user_sex] 编码标识与排序权重',
    ip: '10.12.0.45',
    time: '昨天 15:12',
    status: '已生效',
    icon: 'menu_book',
  },
  {
    id: 'a4',
    module: '组织管理 / 节点变更',
    operator: 'hr_director (组织管理员)',
    detail: '调整 [数字化创新实验室] 归属至技术研发一级部门',
    ip: '10.12.8.22',
    time: '05-16 11:05',
    status: '只读',
    icon: 'account_tree',
  },
]

export type DemoFile = {
  id: string
  name: string
  ext: 'pdf' | 'docx' | 'png' | 'xlsx' | 'zip'
  path: string
  size: string
  updated: string
  level: 'L1' | 'L2' | 'L3' | 'L4' | 'L5'
  /** 列表副标题，说明水印、角色范围或公开方式 */
  hint: string
  /** 行内权限胶囊；缺省时用层级通用文案 */
  levelLabel?: string
  /** 表格中的最后修改人（可带职务） */
  owner: string
  /** 策略摘要里的创建人，不含职务 */
  creator: string
  /** 短哈希，仅用于演示展示 */
  hash: string
  /** 覆盖扩展名默认图标 */
  glyph?: string
  /** 副标题前显示风险圆点 */
  alert?: boolean
}

/** 文件中心本地演示资产，对齐设计稿中的六条样例，不请求后端。 */
export const DEMO_FILES: DemoFile[] = [
  {
    id: 'f1',
    name: '2026年企业数字化转型战略规划书.pdf',
    ext: 'pdf',
    path: '/集团战略办/2026规划/',
    size: '18.4 MB',
    updated: '10分钟前',
    level: 'L5',
    hint: '动态水印 · 严禁导出',
    levelLabel: '绝密审批件 (L5)',
    owner: '张明远 (CTO)',
    creator: '张明远',
    hash: '7e4b...9a0c',
    alert: true,
  },
  {
    id: 'f2',
    name: '集团研发组织架构与薪酬调优草案_v2.docx',
    ext: 'docx',
    path: '/人力资源中心/薪酬评级/',
    size: '4.2 MB',
    updated: '昨天 17:42',
    level: 'L4',
    hint: '特定RBAC角色限定',
    levelLabel: '高管与HR专属 (L4)',
    owner: '林晓 (HRD)',
    creator: '林晓',
    hash: 'a91c...44e2',
  },
  {
    id: 'f3',
    name: '微服务集群网关安全拓扑架构设计.drawio.png',
    ext: 'png',
    path: '/研发中心/基础架构/',
    size: '8.9 MB',
    updated: '2天前',
    level: 'L3',
    hint: '技术研发中心全员',
    levelLabel: '技术研发部限定 (L3)',
    owner: '陈健 (架构师)',
    creator: '陈健',
    hash: 'c33d...18b7',
    glyph: 'schema',
  },
  {
    id: 'f4',
    name: '全员日常差旅与报销费用指引手册_2026.pdf',
    ext: 'pdf',
    path: '/企业规范/财务行政/',
    size: '2.1 MB',
    updated: '2026-03-12',
    level: 'L2',
    hint: '企业认证员工免批阅读',
    levelLabel: '全员内部开放 (L2)',
    owner: '财务部行政组',
    creator: '财务部行政组',
    hash: '18aa...90d1',
    glyph: 'menu_book',
  },
  {
    id: 'f5',
    name: '品牌VI视觉规范与公开对外宣传物料包.zip',
    ext: 'zip',
    path: '/市场公关部/品牌资产/',
    size: '145.0 MB',
    updated: '2026-03-01',
    level: 'L1',
    hint: '可公开生成外链',
    levelLabel: '完全公开共享 (L1)',
    owner: '品牌市场部',
    creator: '品牌市场部',
    hash: 'b70e...22af',
  },
  {
    id: 'f6',
    name: '财务Q1审计底稿与对账凭证归档.xlsx',
    ext: 'xlsx',
    path: '/财务审计/凭证底稿/',
    size: '32.6 MB',
    updated: '2026-03-18',
    level: 'L5',
    hint: '严格双人复核审批',
    levelLabel: '绝密审批件 (L5)',
    owner: '严敏 (财务总监)',
    creator: '严敏',
    hash: 'e2d8...61c4',
  },
]

export type DemoInbox = {
  id: string
  unread: boolean
  category: 'notice' | 'todo' | 'system'
  tag: string
  title: string
  snippet: string
  from: string
  time: string
  priority?: string
  body: string[]
}

export const DEMO_INBOX: DemoInbox[] = [
  {
    id: 'm1',
    unread: true,
    category: 'system',
    tag: '系统维护·紧急',
    title: '【维护通知】生产环境核心数据库平滑升级与停机维护预告',
    snippet:
      '为保障核心交易链路稳定性，将于本周五凌晨对生产库执行滚动升级，预计窗口 02:00–04:00。',
    from: '运维安全中心',
    time: '10分钟前',
    priority: '高优先级',
    body: [
      '各位同事：',
      '为保障生产环境核心数据库的稳定性与安全性，运维安全中心计划于 2026年10月24日（本周五）凌晨 02:00 至 04:00 进行平滑升级与短时停机维护。',
      '影响范围与注意事项：1) 管理控制台只读可用；2) 流程发起与审批短时排队；3) 文件上传下载可能延迟。',
    ],
  },
  {
    id: 'm2',
    unread: true,
    category: 'todo',
    tag: '待办提醒',
    title: '您有 3 条流程待办即将超时',
    snippet: '包含入职权限申请、字典发布与部门交接，请在 SLA 内处理。',
    from: '流程中心',
    time: '1小时前',
    body: ['请前往「我的待办任务」处理即将超时的审批单。'],
  },
  {
    id: 'm3',
    unread: false,
    category: 'notice',
    tag: '公告',
    title: '流程中心 v1.1-RELEASE 已发布',
    snippet: '新增流程引擎套件与全局 Agent 抽屉规范，请各业务线按契约接入。',
    from: '前端基建',
    time: '昨天',
    body: ['流程中心已更新至 v1.1-RELEASE，详情见流程中心 / 流程模型编排。'],
  },
]
