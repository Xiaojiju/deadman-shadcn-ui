export type KnowledgeLevel = 'L1' | 'L2' | 'L3' | 'L4' | 'L5'

export type KnowledgeSpace = {
  id: string
  name: string
  category: string
  level: KnowledgeLevel
  count: number
  hint: string
  members?: string
  owner?: string
  desc?: string
}

export type KnowledgeDoc = {
  id: string
  title: string
  summary: string
  level: string
  heat: number
  owner: string
  status: '已发布' | '受保护'
  spaceId: string
}

export const SPACE_GROUPS: {
  id: string
  title: string
  icon: string
  count: number
  spaces: KnowledgeSpace[]
}[] = [
  {
    id: 'public',
    title: '公共与通识类',
    icon: 'folder',
    count: 12,
    spaces: [
      {
        id: 'handbook',
        name: '新手手册与入职指引',
        category: '公共与通识类',
        level: 'L2',
        count: 16,
        hint: '入职与行政通识',
      },
      {
        id: 'admin',
        name: '差旅与行政考勤规范',
        category: '公共与通识类',
        level: 'L2',
        count: 9,
        hint: '差旅报销与考勤',
      },
    ],
  },
  {
    id: 'rd',
    title: '产研与技术空间',
    icon: 'folder_open',
    count: 24,
    spaces: [
      {
        id: 'arch',
        name: '产研技术与微服务架构规范库',
        category: '产研与技术空间',
        level: 'L3',
        count: 5,
        hint: '研发中心专属',
        members: '48 人',
        owner: '架构委员会 (Arch-Board)',
        desc: '本空间收录核心中台、微服务开发规范、安全编码指南与系统部署标准流程，由架构委员会统一维护。',
      },
      {
        id: 'fe',
        name: '前端工程化技术标准',
        category: '产研与技术空间',
        level: 'L3',
        count: 11,
        hint: '前端与设计令牌',
      },
      {
        id: 'api',
        name: '开放 API 契约与网关',
        category: '产研与技术空间',
        level: 'L3',
        count: 8,
        hint: '网关与契约',
      },
    ],
  },
  {
    id: 'ops',
    title: '核心运营与业务',
    icon: 'folder',
    count: 18,
    spaces: [
      {
        id: 'sop',
        name: '大客户交付 SOP',
        category: '核心运营与业务',
        level: 'L3',
        count: 14,
        hint: '交付与实施',
      },
      {
        id: 'sales',
        name: '销售打法与提成政策',
        category: '核心运营与业务',
        level: 'L4',
        count: 7,
        hint: '销售政策',
      },
    ],
  },
  {
    id: 'secret',
    title: '高密董事会与财务 L5特密',
    icon: 'lock',
    count: 4,
    spaces: [
      {
        id: 'board',
        name: '战略备忘录',
        category: '高密董事会与财务',
        level: 'L5',
        count: 3,
        hint: '董事会资料',
      },
      {
        id: 'equity',
        name: '股权与融资结构',
        category: '高密董事会与财务',
        level: 'L5',
        count: 2,
        hint: '融资结构',
      },
    ],
  },
]

export const KNOWLEDGE_DOCS: KnowledgeDoc[] = [
  {
    id: 'spring-boot-spec',
    spaceId: 'arch',
    title: 'Spring Boot 3.x 企业级微服务开发脚手架与代码规范',
    summary: '包含通用响应封装、全局异常处理、链路追踪与 MyBatis-Plus 最佳实践',
    level: '部门全员可见 (L2)',
    heat: 1420,
    owner: '张三',
    status: '已发布',
  },
  {
    id: 'dag-engine',
    spaceId: 'arch',
    title: '企业工作流引擎 (DAG) 状态机核心设计说明书',
    summary: '支持分布式事件驱动、回滚补偿与高性能有向无环图调度逻辑',
    level: '架构委员会与特权组 (L4)',
    heat: 320,
    owner: '李四',
    status: '已发布',
  },
  {
    id: 'db-rotation',
    spaceId: 'arch',
    title: '核心系统生产数据库迁移与特权账号轮转机制',
    summary:
      '零停机数据切换方案、双活数据校验规则与 DBA 超级权限临时提权与回收清单',
    level: '绝密特许查看 (L5)',
    heat: 42,
    owner: 'Sec_Auditor',
    status: '受保护',
  },
  {
    id: 'ui-tokens',
    spaceId: 'arch',
    title: '通用后台基座前端组件设计规范与 Tailwind 变体清单',
    summary:
      'UI/UX 交互准则、设计令牌 (Design Tokens) 映射与响应式断点对照规范',
    level: '全员内部公开 (L1)',
    heat: 2890,
    owner: '管理员',
    status: '已发布',
  },
  {
    id: 'payment-kms',
    spaceId: 'arch',
    title: '支付网关加密密钥管理方案与灾备演练纪要',
    summary: 'HSM 硬件加密机密钥分割托管、同城双活切流演练及故障预案',
    level: '绝密特许查看 (L5)',
    heat: 88,
    owner: 'Sec_Auditor',
    status: '受保护',
  },
  {
    id: 'handbook-day1',
    spaceId: 'handbook',
    title: '入职第一周检查清单',
    summary: '账号开通、门禁、导师对接与必修课程安排',
    level: '全员公开 (L2)',
    heat: 860,
    owner: '人力资源',
    status: '已发布',
  },
  {
    id: 'admin-travel',
    spaceId: 'admin',
    title: '差旅报销与考勤打卡规范',
    summary: '出差标准、发票要求与弹性考勤口径',
    level: '全员公开 (L2)',
    heat: 540,
    owner: '行政部',
    status: '已发布',
  },
  {
    id: 'fe-tokens',
    spaceId: 'fe',
    title: '设计令牌与组件变体对照表',
    summary: '颜色、字号、圆角与 Tailwind 语义类映射',
    level: '部门全员可见 (L2)',
    heat: 1210,
    owner: '设计系统组',
    status: '已发布',
  },
  {
    id: 'api-gateway',
    spaceId: 'api',
    title: '开放 API 鉴权与网关路由约定',
    summary: '签名、限流、版本前缀与错误码对照',
    level: '部门受控 (L3)',
    heat: 430,
    owner: '平台网关组',
    status: '已发布',
  },
  {
    id: 'sop-delivery',
    spaceId: 'sop',
    title: '大客户交付里程碑 SOP',
    summary: '启动、验收、移交与复盘的标准动作',
    level: '部门受控 (L3)',
    heat: 276,
    owner: '交付中心',
    status: '已发布',
  },
  {
    id: 'sales-policy',
    spaceId: 'sales',
    title: '销售提成与折扣授权政策',
    summary: '折扣档位、特批路径与提成结算周期',
    level: '白名单密级 (L4)',
    heat: 96,
    owner: '销售运营',
    status: '受保护',
  },
  {
    id: 'board-memo',
    spaceId: 'board',
    title: '年度战略备忘录（节选）',
    summary: '董事会纪要摘录，仅限特许名单在线阅读',
    level: '绝密特许查看 (L5)',
    heat: 18,
    owner: '董事会秘书',
    status: '受保护',
  },
  {
    id: 'equity-structure',
    spaceId: 'equity',
    title: '股权与融资结构说明',
    summary: '轮次、表决权与信息隔离范围',
    level: '绝密特许查看 (L5)',
    heat: 11,
    owner: '财务与法务',
    status: '受保护',
  },
]

export const DOC_SOURCE = `## 2. 虚拟线程与核心并发模型落地 (JDK 21+)

> 📌 **架构推荐**：自 Spring Boot 3.2 起底层已原生适配 Project Loom 虚拟线程。

在 \`application.yml\` 中开启全局虚拟线程开关：

\`\`\`yaml
spring:
  threads:
    virtual:
      enabled: true
  task:
    execution:
      pool:
        core-size: 16
\`\`\`

!!! warning "废弃与性能禁用提示"
严禁在 \`@Async\` 中执行长时间 \`synchronized\` 块，避免载体线程 Pinning。
`

export const DOC_OUTLINE = [
  { id: '1', title: '1. 架构总览与技术选型', flag: '无变更' },
  { id: '2', title: '2. JDK 21 虚拟线程规范', flag: '新增内容' },
  { id: '3', title: '3. 链路追踪与 OpenTelemetry', flag: '代码修改' },
  { id: '4', title: '4. 废弃的旧版 Eureka 配置', flag: '完全删除' },
  { id: '5', title: '5. 安全令牌与零信任拦截', flag: '配置调整' },
  { id: '6', title: '6. 统一异常响应与 Result 规范', flag: '无变更' },
]
