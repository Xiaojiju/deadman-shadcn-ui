export type ProcessTab = 'all' | 'todo' | 'urgent' | 'done' | 'start' | 'cc'

export type ProcessTask = {
  id: string
  tab: Exclude<ProcessTab, 'all' | 'urgent'>
  urgent?: boolean
  priority: '紧急加急' | '高优先级' | '普通优先级' | '常规审批'
  waited: string
  title: string
  applicant: string
  org: string
  reviewer: string
  submittedAt?: string
  sla?: string
  summary?: string
}

export const PROCESS_TASKS: ProcessTask[] = [
  {
    id: 'REQ-20261028-8841',
    tab: 'todo',
    urgent: true,
    priority: '紧急加急',
    waited: '4h 前',
    title: '李晨阳 - 云原生架构组高级研发入职与特权系统权限申请',
    applicant: '李晨阳',
    org: '基础架构中心 / 云原生组',
    reviewer: '安全合规审核员 (您)',
    submittedAt: '2026-10-28 14:32',
    sla: '剩余 19h 45m',
    summary:
      '新员工入职分配至云原生高可用容灾演练团队，需开通堡垒机与生产集群观察权限以完成日常稳定性巡检。已签署《企业核心信息安全保密协议》。',
  },
  {
    id: 'FLOW-20261027-3109',
    tab: 'todo',
    priority: '普通优先级',
    waited: '已等待 1 天',
    title: '王思齐 - 数据字典与敏感字典值发布上线审批',
    applicant: '王思齐',
    org: '数据平台部',
    reviewer: '字典委员会',
    submittedAt: '2026-10-27 09:18',
    sla: '剩余 8h',
    summary: '敏感字典值发布上线，等待字典委员会复核编码与权限范围。',
  },
  {
    id: 'FLOW-20261027-1120',
    tab: 'todo',
    urgent: true,
    priority: '高优先级',
    waited: '已等待 18 小时',
    title: '赵铭轩 - 基础架构中心 Q4 硬件服务器扩容配额调配',
    applicant: '赵铭轩',
    org: 'SRE 运维中心',
    reviewer: '资源池合规',
    submittedAt: '2026-10-27 16:02',
    sla: '剩余 6h',
    summary: 'Q4 硬件扩容配额调配，需资源池合规确认后再流转至采购。',
  },
  {
    id: 'FLOW-20261026-9042',
    tab: 'todo',
    priority: '常规审批',
    waited: '已等待 2 天',
    title: '张晓鹏 - 部门新增下级组织「多云容灾协作组」申请',
    applicant: '张晓鹏',
    org: '技术组织部',
    reviewer: '组织编排',
    submittedAt: '2026-10-26 11:20',
    sla: '剩余 12h',
    summary: '申请新增下级组织「多云容灾协作组」，用于跨云容灾协同编制。',
  },
  {
    id: 'FLOW-20261020-5510',
    tab: 'done',
    priority: '常规审批',
    waited: '已办结',
    title: '陈可 - 测试环境只读日志排查权限延期',
    applicant: '陈可',
    org: '质量工程部',
    reviewer: '已由您通过',
    submittedAt: '2026-10-20 10:02',
  },
  {
    id: 'FLOW-20261018-2201',
    tab: 'done',
    priority: '普通优先级',
    waited: '已办结',
    title: '周宁 - 研发工具链账号开通申请',
    applicant: '周宁',
    org: '研发效能组',
    reviewer: '已由您通过',
    submittedAt: '2026-10-18 15:40',
  },
  {
    id: 'FLOW-20261012-0881',
    tab: 'start',
    priority: '普通优先级',
    waited: '处理中',
    title: '我发起的 · 生产变更窗口申请（集群扩容预检）',
    applicant: '当前用户',
    org: '基础架构中心',
    reviewer: '变更委员会',
    submittedAt: '2026-10-12 09:00',
  },
  {
    id: 'FLOW-20261011-3308',
    tab: 'cc',
    priority: '常规审批',
    waited: '待阅',
    title: '抄送 · 全员安全意识培训完成确认',
    applicant: '安全运营',
    org: '安全合规部',
    reviewer: '知会',
    submittedAt: '2026-10-11 18:10',
  },
]

export const PROCESS_DETAIL = {
  id: 'REQ-20261028-8841',
  title: '李晨阳 · 云原生架构组高级研发入职与特权权限申请',
  submittedAt: '2026-10-28 14:32',
  unit: '基础架构 / 云原生组',
  sla: '剩余 19h 45m',
  reviewer: '安全合规审核员 (您)',
  snapshot: '0x9AF83E1',
  profile: '李晨阳  P7 · 资深后端架构师',
  employee: 'USR_20261001 · cy.li@enterprise.cloud',
  manager: '张晓鹏  研发总监 (VP of Infra)',
  managerNote: '已于 2026-10-28 15:10 前置核准',
  privileges: [
    { icon: 'terminal', label: '堡垒机 Root 权限 (Bastion Jump-Host)' },
    { icon: 'cloud', label: '生产环境 Kubernetes 观察与诊断 (Read/Exec)' },
    { icon: 'menu_book', label: '数据字典中心架构变更权' },
  ],
  period: '特权凭证生效期: 90 天',
  reason:
    '新员工入职分配至云原生高可用容灾演练团队，负责多集群网格高可用容灾演练与基础设施故障自愈体系设计。需开通上述堡垒机与生产环境集群观察权限以完成日常稳定性巡检。已签署《企业核心信息安全保密协议》。',
  timeline: [
    {
      state: 'done' as const,
      title: 'Step 1: 提交入职与特权权限申请',
      time: '2026-10-28 14:32',
      note: '发起人: 李晨阳 (USR_20261001) · 客户端自服务平台提交',
    },
    {
      state: 'done' as const,
      title: 'Step 2: 部门主管审核',
      time: '2026-10-28 15:10',
      note: '审核人: 张晓鹏 (研发总监 · 已通过)。评语：“符合业务演练需求，团队入职流程规范，同意开通对应权限。”',
    },
    {
      state: 'current' as const,
      title: 'Step 3: 安全合规部特权准入复核',
      time: '当前节点 · 待您处理',
      note: '停留 4h 15m · 待办受理人: 安全合规审核专员组',
    },
    {
      state: 'pending' as const,
      title: 'Step 4: IT 运维自动化账号开通与 Webhook 调度',
      time: '待触发',
      note: '系统自动化服务 · 依赖 Step 3 授信批复后触发自动化脚本',
    },
  ],
}

export const COMMENT_TEMPLATES = [
  '同意',
  '情况属实，符合合规要求',
  '建议缩小权限范围后再提',
]
