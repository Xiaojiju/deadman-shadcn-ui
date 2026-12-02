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
  /** 空间横幅徽标 */
  icon: string
  /** 横幅密级短标签 */
  levelLabel: string
}

export type KnowledgeDoc = {
  id: string
  title: string
  summary: string
  /** 列表药丸上的完整密级文案 */
  level: string
  levelCode: KnowledgeLevel
  heat: number
  owner: string
  status: '已发布' | '受保护'
  spaceId: string
  /** 行首文档图标 */
  glyph: string
  docCode: string
  version: string
  /** L5 行用绝密底色与「绝密」角标 */
  secret?: boolean
}

export type SpaceGroup = {
  id: string
  title: string
  icon: string
  count: number
  /** 高密分组用 L5 角标代替数量 */
  secret?: boolean
  spaces: KnowledgeSpace[]
}

/** 策略弹窗的可见性范围，仅存在于本地演示状态。 */
export type PolicyScope = 'public' | 'department' | 'whitelist' | 'person'

export type PolicyAction = 'view' | 'comment' | 'edit' | 'export'

export type AccessPolicy = {
  scope: PolicyScope
  roles: string[]
  grants: Record<PolicyAction, { role: boolean; member: boolean }>
  watermark: boolean
  blockCopy: boolean
  blockPrint: boolean
  tempPass: boolean
  tempHours: '4' | '8' | '24'
}

export const SPACE_GROUPS: SpaceGroup[] = [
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
        icon: 'menu_book',
        levelLabel: 'L2 全员公开',
        members: '全员',
        owner: '人力资源',
        desc: '账号开通、导师对接与必修课程，面向全体已认证员工。',
      },
      {
        id: 'admin',
        name: '差旅与行政考勤规范',
        category: '公共与通识类',
        level: 'L2',
        count: 9,
        hint: '差旅报销与考勤',
        icon: 'event_note',
        levelLabel: 'L2 全员公开',
        members: '全员',
        owner: '行政部',
        desc: '出差标准、发票要求与弹性考勤口径。',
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
        icon: 'developer_mode_tv',
        levelLabel: 'L3 部门级受限',
      },
      {
        id: 'fe',
        name: '前端工程化技术标准',
        category: '产研与技术空间',
        level: 'L3',
        count: 11,
        hint: '前端与设计令牌',
        icon: 'palette',
        levelLabel: 'L3 部门级受限',
        members: '16 人',
        owner: '设计系统组',
        desc: '颜色、字号、圆角与 Tailwind 语义类映射，由设计系统组维护。',
      },
      {
        id: 'api',
        name: '开放 API 契约与网关',
        category: '产研与技术空间',
        level: 'L3',
        count: 8,
        hint: '网关与契约',
        icon: 'hub',
        levelLabel: 'L3 部门级受限',
        members: '12 人',
        owner: '平台网关组',
        desc: '签名、限流、版本前缀与错误码对照。',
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
        icon: 'assignment',
        levelLabel: 'L3 部门级受限',
        members: '22 人',
        owner: '交付中心',
        desc: '启动、验收、移交与复盘的标准动作。',
      },
      {
        id: 'sales',
        name: '销售打法与提成政策',
        category: '核心运营与业务',
        level: 'L4',
        count: 7,
        hint: '销售政策',
        icon: 'payments',
        levelLabel: 'L4 白名单密级',
        members: '9 人',
        owner: '销售运营',
        desc: '折扣档位、特批路径与提成结算周期，仅白名单可查阅。',
      },
    ],
  },
  {
    id: 'secret',
    title: '高密董事会与财务',
    icon: 'lock',
    count: 4,
    secret: true,
    spaces: [
      {
        id: 'board',
        name: '战略备忘录',
        category: '高密董事会与财务',
        level: 'L5',
        count: 3,
        hint: '董事会资料',
        icon: 'gavel',
        levelLabel: 'L5 绝密管控',
        members: '6 人',
        owner: '董事会秘书',
        desc: '董事会纪要摘录，仅限特许名单在线阅读。',
      },
      {
        id: 'equity',
        name: '股权与融资结构',
        category: '高密董事会与财务',
        level: 'L5',
        count: 2,
        hint: '融资结构',
        icon: 'account_balance',
        levelLabel: 'L5 绝密管控',
        members: '4 人',
        owner: '财务与法务',
        desc: '轮次、表决权与信息隔离范围。',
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
    levelCode: 'L2',
    heat: 1420,
    owner: '张三',
    status: '已发布',
    glyph: 'article',
    docCode: 'DOC-SB-2024-18',
    version: 'v2.4',
  },
  {
    id: 'dag-engine',
    spaceId: 'arch',
    title: '企业工作流引擎 (DAG) 状态机核心设计说明书',
    summary: '支持分布式事件驱动、回滚补偿与高性能有向无环图调度逻辑',
    level: '架构委员会与特权组 (L4)',
    levelCode: 'L4',
    heat: 320,
    owner: '李四',
    status: '已发布',
    glyph: 'schema',
    docCode: 'DOC-DAG-2024-07',
    version: 'v1.8',
  },
  {
    id: 'db-rotation',
    spaceId: 'arch',
    title: '核心系统生产数据库迁移与特权账号轮转机制',
    summary:
      '零停机数据切换方案、双活数据校验规则与 DBA 超级权限临时提权与回收清单',
    level: '绝密特许查看 (L5)',
    levelCode: 'L5',
    heat: 42,
    owner: 'Sec_Auditor',
    status: '受保护',
    glyph: 'encrypted',
    docCode: 'DOC-DB-2024-09',
    version: 'v2.4',
    secret: true,
  },
  {
    id: 'ui-tokens',
    spaceId: 'arch',
    title: '通用后台基座前端组件设计规范与 Tailwind 变体清单',
    summary: 'UI/UX 交互准则、设计令牌 (Design Tokens) 映射与响应式断点对照规范',
    level: '全员内部公开 (L1)',
    levelCode: 'L1',
    heat: 2890,
    owner: '管理员',
    status: '已发布',
    glyph: 'palette',
    docCode: 'DOC-UI-2024-03',
    version: 'v3.1',
  },
  {
    id: 'payment-kms',
    spaceId: 'arch',
    title: '支付网关加密密钥管理方案与灾备演练纪要',
    summary: 'HSM 硬件加密机密钥分割托管、同城双活切流演练及故障预案',
    level: '绝密特许查看 (L5)',
    levelCode: 'L5',
    heat: 88,
    owner: 'Sec_Auditor',
    status: '受保护',
    glyph: 'key_vertical',
    docCode: 'DOC-KMS-2024-11',
    version: 'v1.2',
    secret: true,
  },
  {
    id: 'handbook-day1',
    spaceId: 'handbook',
    title: '入职第一周检查清单',
    summary: '账号开通、门禁、导师对接与必修课程安排',
    level: '全员公开 (L2)',
    levelCode: 'L2',
    heat: 860,
    owner: '人力资源',
    status: '已发布',
    glyph: 'checklist',
    docCode: 'DOC-HR-2024-01',
    version: 'v1.0',
  },
  {
    id: 'admin-travel',
    spaceId: 'admin',
    title: '差旅报销与考勤打卡规范',
    summary: '出差标准、发票要求与弹性考勤口径',
    level: '全员公开 (L2)',
    levelCode: 'L2',
    heat: 540,
    owner: '行政部',
    status: '已发布',
    glyph: 'flight',
    docCode: 'DOC-ADM-2024-04',
    version: 'v2.0',
  },
  {
    id: 'fe-tokens',
    spaceId: 'fe',
    title: '设计令牌与组件变体对照表',
    summary: '颜色、字号、圆角与 Tailwind 语义类映射',
    level: '部门全员可见 (L2)',
    levelCode: 'L2',
    heat: 1210,
    owner: '设计系统组',
    status: '已发布',
    glyph: 'style',
    docCode: 'DOC-FE-2024-06',
    version: 'v1.6',
  },
  {
    id: 'api-gateway',
    spaceId: 'api',
    title: '开放 API 鉴权与网关路由约定',
    summary: '签名、限流、版本前缀与错误码对照',
    level: '部门受控 (L3)',
    levelCode: 'L3',
    heat: 430,
    owner: '平台网关组',
    status: '已发布',
    glyph: 'api',
    docCode: 'DOC-API-2024-02',
    version: 'v2.1',
  },
  {
    id: 'sop-delivery',
    spaceId: 'sop',
    title: '大客户交付里程碑 SOP',
    summary: '启动、验收、移交与复盘的标准动作',
    level: '部门受控 (L3)',
    levelCode: 'L3',
    heat: 276,
    owner: '交付中心',
    status: '已发布',
    glyph: 'flag',
    docCode: 'DOC-SOP-2024-08',
    version: 'v1.4',
  },
  {
    id: 'sales-policy',
    spaceId: 'sales',
    title: '销售提成与折扣授权政策',
    summary: '折扣档位、特批路径与提成结算周期',
    level: '白名单密级 (L4)',
    levelCode: 'L4',
    heat: 96,
    owner: '销售运营',
    status: '受保护',
    glyph: 'shield',
    docCode: 'DOC-SAL-2024-05',
    version: 'v1.1',
  },
  {
    id: 'board-memo',
    spaceId: 'board',
    title: '年度战略备忘录（节选）',
    summary: '董事会纪要摘录，仅限特许名单在线阅读',
    level: '绝密特许查看 (L5)',
    levelCode: 'L5',
    heat: 18,
    owner: '董事会秘书',
    status: '受保护',
    glyph: 'encrypted',
    docCode: 'DOC-BOD-2024-01',
    version: 'v0.9',
    secret: true,
  },
  {
    id: 'equity-structure',
    spaceId: 'equity',
    title: '股权与融资结构说明',
    summary: '轮次、表决权与信息隔离范围',
    level: '绝密特许查看 (L5)',
    levelCode: 'L5',
    heat: 11,
    owner: '财务与法务',
    status: '受保护',
    glyph: 'account_balance',
    docCode: 'DOC-EQ-2024-02',
    version: 'v1.0',
    secret: true,
  },
]

/**
 * 按密级给出策略弹窗初值。L4/L5 默认白名单 + 水印/禁复制/禁打印。
 * 调用方只把它放进组件 state，不会请求权限服务。
 */
export function defaultPolicy(level: KnowledgeLevel): AccessPolicy {
  const restricted = level === 'L4' || level === 'L5'
  const scope: PolicyScope =
    level === 'L1' || level === 'L2'
      ? 'public'
      : level === 'L3'
        ? 'department'
        : 'whitelist'
  return {
    scope,
    roles: restricted
      ? ['SEC_CORE_DBA', 'ARCH_COMMITTEE']
      : ['ARCH_COMMITTEE'],
    grants: {
      view: { role: true, member: level === 'L1' || level === 'L2' },
      comment: { role: true, member: false },
      edit: { role: !restricted, member: false },
      export: { role: false, member: false },
    },
    watermark: level !== 'L1',
    blockCopy: restricted,
    blockPrint: restricted,
    tempPass: restricted,
    tempHours: '4',
  }
}

export const DOC_SOURCE = `# Spring Boot 3.x 企业级微服务开发脚手架与代码规范

## 1. 架构总览与技术选型

统一响应、全局异常与链路追踪作为基座约束，由架构委员会维护基线。

## 2. 虚拟线程与核心并发模型落地 (JDK 21+)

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
严禁在 \`@Async\` 中执行长时间 \`synchronized\` 块，避免载体线程 Pinning。统一改用 \`ReentrantLock\`。

### 2.1 载体线程防困着最佳实践

阻塞 IO 必须走虚拟线程友好的客户端，禁止在请求线程里做无界同步等待。

## 3. 链路追踪与 OpenTelemetry

入口网关注入 traceparent，业务日志只打印 traceId，不打印令牌与密钥。

## 4. 废弃的旧版 Eureka 迁移

\`@EnableEurekaClient\` 已删除，客户端改为 \`@AutoConfiguration\` 与 Spring Cloud 2023 发现客户端。

## 5. 安全令牌与零信任拦截器

访问令牌只在网关校验，服务间调用使用短时内部凭证，禁止把用户令牌透传到下游。

## 6. 统一异常响应与 Result 规范

业务失败返回 Result 错误码，不把堆栈与 SQL 写进响应体。
`

export const DOC_OUTLINE = [
  { id: '1', title: '1. 架构总览与技术选型', flag: '无变更' },
  { id: '2', title: '2. JDK 21 虚拟线程规范', flag: '新增内容' },
  { id: '3', title: '3. 链路追踪与 OpenTelemetry', flag: '代码修改' },
  { id: '4', title: '4. 废弃的旧版 Eureka 配置', flag: '完全删除' },
  { id: '5', title: '5. 安全令牌与零信任拦截', flag: '配置调整' },
  { id: '6', title: '6. 统一异常响应与 Result 规范', flag: '无变更' },
]

export const DOC_HISTORY = [
  { ver: 'v2.4.0', note: '最新发布 · 2026-10-18', sha: '8f92bdc' },
  { ver: 'v2.3.2', note: '2026-09-15 提交 · 架构评审', sha: '3a10df8' },
  { ver: 'v2.3.1', note: '2026-08-30 提交 · 缺陷修复', sha: '91c2aa0' },
  { ver: 'v2.2.0', note: '2026-06-12 提交 · 正式基线', sha: '44b11e2' },
]

export const DIFF_BASES = [
  { id: 'v2.3.2', label: 'v2.3.2 (2026-09-15 提交 · 架构评审)', sha: '3a10df8' },
  { id: 'v2.3.1', label: 'v2.3.1 (2026-08-30 提交 · 缺陷修复)', sha: '91c2aa0' },
  { id: 'v2.2.0', label: 'v2.2.0 (2026-06-12 提交 · 正式基线)', sha: '44b11e2' },
]

export const DIFF_CURRENTS = [
  { id: 'v2.4.0', label: 'v2.4.0 (最新发布 · 2026-10-18)', sha: '8f92bdc' },
  { id: 'v2.4.0-rc2', label: 'v2.4.0-RC2 (2026-10-15 预发布)', sha: 'c81aa10' },
  { id: 'v2.4.0-rc1', label: 'v2.4.0-RC1 (2026-10-08 体验包)', sha: 'aa01920' },
]

export const PROSE_DIFF = {
  heading: '2. JDK 21 虚拟线程与核心并发模型规范',
  badge: 'Doc Diff',
  baseTitle: '基准基线 · v2.3.2',
  baseSha: '3a10df8',
  baseBody:
    'Spring Boot 2.7.x 框架在处理高并发网络 I/O 阻塞调用时，严格依赖底层操作系统内核线程池（Platform Threads）。默认线程池容量受限于主机内存，通常在 server.tomcat.threads.max=200 上下进行调优，高吞吐场景容易产生线程上下文切换开销与受限栈溢出风险。',
  baseNote: '已废弃传统平台线程栈核心处理',
  currentTitle: '当前对照 · v2.4.0',
  currentSha: '8f92bdc',
  currentBody:
    '架构升级至 Spring Boot 3.2+ 与 JDK 21，全局强制启用虚拟线程（Virtual Threads - Project Loom）。在非 CPU 密集型的阻塞 Web 交互与 RPC 调用中，由 JVM 调度至轻量级载体线程运行，解除连接数与系统原生线程绑定的硬件瓶颈，吞吐量提升约 240%。',
  currentNote: '已并入产研基线决议 (REQ-20261018-092)',
}

export type DiffLine = { n: number; text: string; mark: 'same' | 'del' | 'add' }

export const CODE_DIFF: { file: string; left: DiffLine[]; right: DiffLine[] } = {
  file: 'OrderServiceClientConfig.java',
  left: [
    { n: 45, text: '@Configuration', mark: 'same' },
    { n: 46, text: '@EnableEurekaClient', mark: 'del' },
    { n: 47, text: 'public class OrderClientLegacyConfiguration {', mark: 'del' },
    { n: 48, text: '    @Bean', mark: 'same' },
    { n: 49, text: '    @LoadBalanced', mark: 'same' },
    { n: 50, text: '    public RestTemplate restTemplate() {', mark: 'del' },
    { n: 51, text: '        return new RestTemplateBuilder()', mark: 'del' },
    { n: 52, text: '            .setConnectTimeout(Duration.ofSeconds(3))', mark: 'del' },
    { n: 53, text: '            .build();', mark: 'del' },
    { n: 54, text: '    }', mark: 'same' },
    { n: 55, text: '}', mark: 'same' },
  ],
  right: [
    { n: 45, text: '@Configuration', mark: 'same' },
    { n: 46, text: '@AutoConfiguration', mark: 'add' },
    { n: 47, text: 'public class OrderClient3xConfiguration {', mark: 'add' },
    { n: 48, text: '    @Bean', mark: 'same' },
    { n: 49, text: '    public HttpInterfacesClient', mark: 'add' },
    { n: 50, text: '            builder() {', mark: 'add' },
    { n: 51, text: '        return HttpServiceProxyFactory', mark: 'add' },
    { n: 52, text: '            .builderFor(RestClient', mark: 'add' },
    { n: 53, text: '                .builder()', mark: 'add' },
    { n: 54, text: '                .baseUrl("http://order-service-cluster")', mark: 'add' },
    { n: 55, text: '                .build())', mark: 'add' },
    { n: 56, text: '            .createClient(HttpInterfacesClient.class);', mark: 'add' },
  ],
}

export const CONFIG_MATRIX = [
  {
    name: 'connect-timeout',
    base: '5000ms',
    baseNote: '响应宽容容错',
    current: '1500ms',
    currentNote: '快失败保护',
  },
  {
    name: 'read-timeout',
    base: '3000ms',
    baseNote: '读超时',
    current: '800ms',
    currentNote: '保持不烫',
  },
  {
    name: 'retry.max-attempts',
    base: '1',
    baseNote: '无重试过载',
    current: '3',
    currentNote: '指数退避重试机制',
  },
]
