import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DemoMark } from '@/components/business/demo-mark'
import { MaterialIcon } from '@/components/business/material-icon'

/** 与 AppShell `lg:pr-[420px]` 对齐的抽屉宽度。 */
export const COPILOT_PANEL_WIDTH = 420

type Intent = 'guide' | 'faq' | 'task' | 'nav'
type FnStatus = 'pending' | 'tuning' | 'confirmed'

type ExtraItem =
  | { id: string; type: 'user'; text: string }
  | { id: string; type: 'assistant'; text: string }
  | { id: string; type: 'nav' }

type PageContext = {
  title: string
  trail: string
  icon: string
  /** 上下文条右侧状态，流程草稿页用「草稿同步中」。 */
  sync: string
}

const FAQS = [
  {
    id: 'roles',
    icon: 'help',
    iconClass: 'text-secondary',
    q: '如何为新入职同事批量分配角色？',
    a: '在「用户管理」勾选多名同事后使用批量分配角色。这是本地演示说明，不会写入角色关系。',
  },
  {
    id: 'admin',
    icon: 'lock_reset',
    iconClass: 'text-secondary',
    q: '超级管理员账号为什么无法直接删除？',
    a: '超级管理员受内置保护策略约束，不能在列表里直接删除，需要先转移职责或降级。此回复仅为演示，未查询账号接口。',
  },
  {
    id: 'create',
    icon: 'auto_fix_high',
    iconClass: 'text-status-success',
    q: '帮我给新入职的“张三”创建账号',
    a: '创建账号同样必须先出确认卡片，确认后才允许调用接口。请看上方采购审批的 Function Calling 卡片，确认按钮只更新本地说明。',
  },
] as const

/**
 * 按当前路由生成上下文条。标题跟真实页面走，采购模型页沿用设计稿里的「采购流编排」。
 */
function contextFrom(pathname?: string): PageContext {
  if (!pathname || pathname === '/' || pathname.startsWith('/overview')) {
    return {
      title: '系统概览',
      trail: '工作台 / 系统概览',
      icon: 'dashboard',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/system/users')) {
    return {
      title: '用户管理',
      trail: '系统管理 / 用户管理',
      icon: 'group',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/system/departments')) {
    return {
      title: '部门管理',
      trail: '系统管理 / 部门管理',
      icon: 'domain',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/system/positions')) {
    return {
      title: '职位管理',
      trail: '系统管理 / 职位管理',
      icon: 'badge',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/system/roles')) {
    return {
      title: '角色与权限',
      trail: '系统管理 / 角色与权限',
      icon: 'admin_panel_settings',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/system/permissions')) {
    return {
      title: '权限目录',
      trail: '系统管理 / 权限目录',
      icon: 'key',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/system/dictionaries')) {
    return {
      title: '数据字典',
      trail: '系统管理 / 数据字典',
      icon: 'dictionary',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/system/audit')) {
    return {
      title: '审计日志',
      trail: '系统管理 / 审计日志',
      icon: 'history',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/process/models')) {
    return {
      title: '采购流编排',
      trail: '流程中心 / 采购流编排',
      icon: 'account_tree',
      sync: '草稿同步中',
    }
  }
  if (pathname.startsWith('/process/start')) {
    return {
      title: '发起流程审批',
      trail: '流程中心 / 发起流程审批',
      icon: 'playlist_add',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/process/archived')) {
    return {
      title: '已归档',
      trail: '流程中心 / 已归档',
      icon: 'inventory_2',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/process')) {
    return {
      title: '待办任务',
      trail: '流程中心 / 待办任务',
      icon: 'account_tree',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/knowledge')) {
    return {
      title: '企业知识库',
      trail: '知识库 / 企业知识库',
      icon: 'menu_book',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/files')) {
    return {
      title: '文件管理',
      trail: '文件 / 文件管理',
      icon: 'folder',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/messages')) {
    return {
      title: '消息中心',
      trail: '消息中心',
      icon: 'mail',
      sync: '实时同步',
    }
  }
  if (pathname.startsWith('/settings')) {
    return {
      title: '个人设置',
      trail: '工作台 / 个人设置',
      icon: 'settings',
      sync: '实时同步',
    }
  }
  return {
    title: '当前页面',
    trail: pathname,
    icon: 'visibility',
    sync: '实时同步',
  }
}

/**
 * 本地意图分流：只决定滚动到哪一段演示，或补一条导航卡片。
 * 不请求模型。命中流程/报错类句子时复用已种入的卡片，避免重复堆叠。
 */
function replyFor(text: string): { items: ExtraItem[]; scrollTo: string } {
  if (/流程|万元|审批|复核|副总裁/.test(text)) {
    return {
      scrollTo: 'copilot-task',
      items: [
        {
          id: '',
          type: 'assistant',
          text: '这类变更仍使用下方的确认卡片。点击「确认应用并保存」只会更新本地说明，不会调用 update_approval_policy。',
        },
      ],
    }
  }
  if (/删除|错误|部门|拦截/.test(text)) {
    return {
      scrollTo: 'copilot-qa',
      items: [
        {
          id: '',
          type: 'assistant',
          text: '删除被拦截的原因见上方答疑卡片：在职员工与在途审批都未清空。此为本地演示，未查询部门数据。',
        },
      ],
    }
  }
  if (/权限|审计|直达|导航/.test(text)) {
    return {
      scrollTo: 'copilot-nav',
      items: [
        {
          id: '',
          type: 'assistant',
          text: '已按你的描述匹配到角色授权入口，见导航卡片。本地演示不会修改权限。',
        },
        { id: '', type: 'nav' },
      ],
    }
  }
  return {
    scrollTo: 'copilot-extra',
    items: [
      {
        id: '',
        type: 'assistant',
        text: `已记下你的问题：「${text}」。当前是本地演示，不会请求模型或业务接口。可以点下方胶囊查看答疑或确认卡片。`,
      },
    ],
  }
}

/**
 * 全局业务助手右侧抽屉。固定 420px，由 AppShell 控制开合。
 * 对话、确认与微调都停在本地状态。
 */
export function GlobalCopilotPanel({
  open,
  onClose,
  pathname,
}: {
  open: boolean
  onClose: () => void
  pathname?: string
}) {
  const ctx = useMemo(() => contextFrom(pathname), [pathname])
  const [intent, setIntent] = useState<Intent>('guide')
  const [input, setInput] = useState('')
  const [hint, setHint] = useState<string>()
  const [fnStatus, setFnStatus] = useState<FnStatus>('pending')
  const [extra, setExtra] = useState<ExtraItem[]>([])
  const [scrollNonce, setScrollNonce] = useState(0)
  const seq = useRef(0)
  const pendingScroll = useRef<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // 等新消息挂上后再滚动，避免节点还不在文档里。
  useEffect(() => {
    if (!pendingScroll.current) return
    const id = pendingScroll.current
    pendingScroll.current = null
    document.getElementById(id)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }, [scrollNonce])

  function scrollTo(id: string) {
    pendingScroll.current = id
    setScrollNonce((value) => value + 1)
  }

  function nextId(prefix: string) {
    seq.current += 1
    return `${prefix}-${seq.current}`
  }

  function reset() {
    setIntent('guide')
    setInput('')
    setHint(undefined)
    setFnStatus('pending')
    setExtra([])
    scrollTo('copilot-top')
  }

  function push(items: ExtraItem[], scrollToId: string) {
    const stamped = items.map((item) => ({
      ...item,
      id: item.id || nextId(item.type),
    }))
    setExtra((prev) => {
      const hasNav = prev.some((item) => item.type === 'nav')
      const next = stamped.filter((item) => item.type !== 'nav' || !hasNav)
      if (next.length === 0) return prev
      return [...prev, ...next]
    })
    scrollTo(scrollToId)
  }

  function askFaq(id: (typeof FAQS)[number]['id']) {
    const faq = FAQS.find((item) => item.id === id)
    if (!faq) return
    setIntent(id === 'create' ? 'task' : 'faq')
    push(
      [
        { id: '', type: 'user', text: faq.q },
        { id: '', type: 'assistant', text: faq.a },
      ],
      'copilot-extra'
    )
  }

  function submit() {
    const text = input.trim()
    if (!text) return
    const reply = replyFor(text)
    setInput('')
    setIntent(
      reply.scrollTo === 'copilot-task'
        ? 'task'
        : reply.scrollTo === 'copilot-qa'
          ? 'faq'
          : reply.scrollTo === 'copilot-nav'
            ? 'nav'
            : 'guide'
    )
    push([{ id: '', type: 'user', text }, ...reply.items], reply.scrollTo)
  }

  function confirmPolicy() {
    // 确认只改本地状态，故意不发请求。
    setFnStatus('confirmed')
    setIntent('task')
    setHint('已在本地演示中记下确认，未调用系统 API。')
  }

  function tunePolicy() {
    setFnStatus('tuning')
    setIntent('task')
    setHint('已进入微调。补充条件只留在输入框，不会提交变更。')
    inputRef.current?.focus()
  }

  const fnBadge =
    fnStatus === 'confirmed'
      ? { label: '已本地确认', tone: 'success' as const }
      : fnStatus === 'tuning'
        ? { label: '微调中', tone: 'brand' as const }
        : { label: '待确认执行', tone: 'warning' as const }

  return (
    <aside
      aria-hidden={!open}
      aria-label='全能业务助手'
      className={cn(
        'fixed top-0 right-0 z-40 flex h-dvh w-[420px] max-w-[100vw] flex-col border-l border-border bg-surface-container-lowest shadow-[-12px_0_32px_rgba(15,23,42,0.08)] transition-transform duration-300 ease-out',
        open ? 'translate-x-0' : 'pointer-events-none translate-x-full'
      )}
    >
      <header className='flex shrink-0 items-center justify-between gap-3 border-b border-border bg-gradient-to-r from-secondary-fixed/80 via-surface-container-low/70 to-surface-container-lowest px-4 py-3.5'>
        <div className='flex min-w-0 items-center gap-2.5'>
          <span className='flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground shadow-sm'>
            <MaterialIcon name='smart_toy' size={18} />
          </span>
          <div className='min-w-0'>
            <div className='flex items-center gap-1.5'>
              <h2 className='font-body-md-medium text-on-surface'>全能业务助手</h2>
              <span className='rounded bg-secondary-fixed px-1.5 py-0.5 font-label-sm text-on-secondary-fixed'>
                Copilot
              </span>
              <DemoMark />
            </div>
            <p className='mt-0.5 flex items-center gap-1 font-label-sm text-muted-foreground'>
              <span className='size-1.5 animate-pulse rounded-full bg-status-success' />
              就绪 · 随时提问本页操作
            </p>
          </div>
        </div>
        <div className='flex shrink-0 items-center gap-0.5 text-muted-foreground'>
          <IconButton label='重新开始' onClick={reset}>
            <MaterialIcon name='refresh' size={18} />
          </IconButton>
          <IconButton label='收起' onClick={onClose}>
            <MaterialIcon name='close' size={18} />
          </IconButton>
        </div>
      </header>

      <div className='flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/60 px-4 py-2'>
        <p className='flex min-w-0 items-center gap-1.5 font-label-sm text-on-surface'>
          <MaterialIcon name={ctx.icon} size={16} className='text-secondary' />
          <span className='shrink-0 text-muted-foreground'>感知当前所在：</span>
          <span className='truncate font-medium'>{ctx.trail}</span>
        </p>
        <span
          className={cn(
            'shrink-0 rounded border px-1.5 py-0.5 font-label-sm',
            ctx.sync === '草稿同步中'
              ? 'border-status-success/30 bg-status-success-bg-light text-status-success'
              : 'border-secondary/20 bg-secondary-fixed text-on-secondary-fixed'
          )}
        >
          {ctx.sync}
        </span>
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto'>
        <div className='flex flex-col gap-4 p-4'>
          <div id='copilot-top' className='scroll-mt-3'>
            <AssistantBlock>
              <TextBubble>
                <p className='mb-1 font-body-md-medium text-on-surface'>
                  您好！我是您的系统业务向导 👋
                </p>
                <p>
                  检测到您正在「{ctx.title}
                  」页面。无论是指南答疑、查询为什么某账号被冻结，还是帮您快捷开通新员工权限，直接告诉我即可！
                </p>
              </TextBubble>
            </AssistantBlock>
          </div>

          <div className='flex flex-col gap-2 pl-9'>
            <p className='flex items-center gap-1 font-label-sm text-muted-foreground'>
              <MaterialIcon name='bolt' size={14} className='text-status-warning' />
              本页面用户常问问题：
            </p>
            {FAQS.map((item) => (
              <button
                key={item.id}
                type='button'
                className='group flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface-container-lowest px-2.5 py-2 text-left font-body-sm text-on-surface shadow-sm hover:border-secondary/40 hover:bg-secondary-fixed/40'
                onClick={() => askFaq(item.id)}
              >
                <span className='flex min-w-0 items-center gap-2'>
                  <MaterialIcon
                    name={item.icon}
                    size={16}
                    className={item.iconClass}
                  />
                  <span className='truncate'>{item.q}</span>
                </span>
                <MaterialIcon
                  name='chevron_right'
                  size={16}
                  className='text-muted-foreground group-hover:text-secondary'
                />
              </button>
            ))}
          </div>

          <p className='font-label-sm text-muted-foreground'>本地演示对话</p>

          <div id='copilot-qa' className='flex scroll-mt-3 flex-col gap-4'>
            <UserBlock>
              为什么我刚才点击删除“新零售运营部”时，系统弹出红色错误无法删除？
            </UserBlock>
            <AssistantBlock>
              <TextBubble>
                为您调取了系统审计与数据库依赖关系，该部门当前受
                <strong>「组织完整性安全策略」</strong>
                保护：
              </TextBubble>
              <div className='flex flex-col gap-2 rounded-xl border border-status-warning/40 bg-status-warning-bg-light p-3 text-on-surface'>
                <p className='flex items-center gap-1.5 font-label-sm font-semibold text-status-warning'>
                  <MaterialIcon name='warning' size={16} />
                  拦截原因明细 (PRD 6.5 约束)
                </p>
                <ul className='flex flex-col gap-1.5 font-label-sm text-on-surface-variant'>
                  <li>该部门下仍有 14 位在职员工归属，不可直接注销。</li>
                  <li>存在 2 笔进行中的审批流正以该部门主管作为审批人。</li>
                </ul>
                <div className='flex items-center justify-between gap-2 border-t border-status-warning/30 pt-2'>
                  <span className='font-label-sm text-status-warning'>
                    建议解决步骤：人员调动 ➔ 审批交接
                  </span>
                  <button
                    type='button'
                    className='inline-flex shrink-0 items-center gap-1 rounded bg-status-warning px-2 py-1 font-label-sm text-white'
                    onClick={() =>
                      setHint('名单为演示数据，未查询用户接口。')
                    }
                  >
                    查看该部14人名单
                    <MaterialIcon name='open_in_new' size={12} />
                  </button>
                </div>
              </div>
              <div className='flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-container-lowest p-3 shadow-sm'>
                <div>
                  <p className='font-label-sm font-semibold text-on-surface'>
                    快速转移人员并清理
                  </p>
                  <p className='font-label-sm text-muted-foreground'>
                    调用批量人员调拨向导
                  </p>
                </div>
                <Button
                  variant='secondary'
                  size='sm'
                  onClick={() =>
                    setHint('人员调拨向导为本地演示，未打开真实流程。')
                  }
                >
                  开始调动
                </Button>
              </div>
            </AssistantBlock>
          </div>

          <div id='copilot-task' className='flex scroll-mt-3 flex-col gap-4'>
            <UserBlock>
              帮我把采购审批流程改一下，只要金额超过1万元，自动转交副总裁双人复核。
            </UserBlock>
            <AssistantBlock>
              <p className='font-body-sm text-on-surface'>
                已自动完成意图解析与规则映射，生成变更确认卡片：
              </p>
              {/* 形态 C：确认前只展示 Diff，确认后不发请求。 */}
              <div className='flex flex-col gap-2.5 rounded-xl border-2 border-secondary/30 bg-surface-container-lowest p-3 shadow-sm'>
                <div className='flex items-center justify-between gap-2 border-b border-border pb-2'>
                  <p className='flex min-w-0 items-center gap-1 font-label-sm font-semibold text-secondary'>
                    <MaterialIcon name='bolt' size={16} />
                    <span className='truncate font-code-sm'>
                      Function: update_approval_policy
                    </span>
                  </p>
                  <Badge tone={fnBadge.tone}>{fnBadge.label}</Badge>
                </div>
                <div className='flex flex-col gap-1.5 rounded-lg border border-border bg-muted/70 p-2'>
                  <p className='font-label-sm text-muted-foreground line-through'>
                    原规则：金额 ≥ 10,000 ➔ 财务总监终审
                  </p>
                  <p className='font-label-sm font-semibold text-secondary'>
                    新规则：金额 ≥ 10,000 ➔{' '}
                    <span className='rounded bg-secondary-fixed px-1 py-0.5 text-on-secondary-fixed'>
                      副总裁双人交叉复核
                    </span>
                  </p>
                </div>
                <p className='flex items-center gap-1.5 font-label-sm text-status-success'>
                  <MaterialIcon name='check_circle' size={14} />
                  权限矩阵与审批角色合法性校验通过
                </p>
                <div className='flex items-center gap-2'>
                  <Button
                    variant='brand'
                    size='sm'
                    className='flex-1 bg-secondary text-secondary-foreground hover:opacity-90'
                    disabled={fnStatus === 'confirmed'}
                    onClick={confirmPolicy}
                  >
                    <MaterialIcon name='offline_bolt' size={14} />
                    确认应用并保存
                  </Button>
                  <Button
                    variant='secondary'
                    size='sm'
                    disabled={fnStatus === 'confirmed'}
                    onClick={tunePolicy}
                  >
                    微调
                  </Button>
                </div>
                {fnStatus !== 'pending' ? (
                  <p className='font-label-sm text-muted-foreground'>
                    {fnStatus === 'confirmed'
                      ? '已在本地演示中记下确认，未调用系统 API。'
                      : '微调只保留在本地输入，不会提交变更。'}
                  </p>
                ) : null}
              </div>
            </AssistantBlock>
          </div>

          <div id='copilot-extra' className='flex scroll-mt-3 flex-col gap-4'>
            {extra.map((item) =>
              item.type === 'user' ? (
                <UserBlock key={item.id}>{item.text}</UserBlock>
              ) : item.type === 'assistant' ? (
                <AssistantBlock key={item.id}>
                  <TextBubble>{item.text}</TextBubble>
                </AssistantBlock>
              ) : (
                <NavThread key={item.id} />
              )
            )}
          </div>
        </div>
      </div>

      <footer className='shrink-0 border-t border-border bg-surface-container-lowest p-3.5'>
        {hint ? (
          <p
            aria-live='polite'
            className='mb-2 font-label-sm text-muted-foreground'
          >
            {hint}
          </p>
        ) : null}
        <div className='mb-2 flex items-center gap-1.5 overflow-x-auto'>
          <IntentChip
            active={intent === 'guide'}
            onClick={() => {
              setIntent('guide')
              scrollTo('copilot-top')
            }}
          >
            🔍 本页功能怎么用
          </IntentChip>
          <IntentChip
            active={intent === 'faq'}
            onClick={() => {
              setIntent('faq')
              scrollTo('copilot-qa')
            }}
          >
            ❓ 报错排查
          </IntentChip>
          <IntentChip
            active={intent === 'task'}
            onClick={() => {
              setIntent('task')
              scrollTo('copilot-task')
            }}
          >
            ✨ 帮我操作
          </IntentChip>
          <IntentChip
            active={intent === 'nav'}
            onClick={() => {
              setIntent('nav')
              push([{ id: '', type: 'nav' }], 'copilot-nav')
            }}
          >
            🧭 直达导航
          </IntentChip>
        </div>
        <form
          className='rounded-xl border border-border bg-muted focus-within:border-secondary focus-within:bg-surface-container-lowest focus-within:ring-2 focus-within:ring-secondary/20'
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder='问本页功能、业务疑问，或让助手代办...'
            className='w-full bg-transparent px-3 py-2.5 font-body-sm text-on-surface outline-none placeholder:text-muted-foreground'
          />
          <div className='flex items-center justify-between border-t border-border/70 px-2.5 py-1.5'>
            <div className='flex items-center gap-1 text-muted-foreground'>
              <IconButton
                label='语音输入（演示）'
                onClick={() => setHint('语音输入为本地演示，未采集音频。')}
              >
                <MaterialIcon name='mic' size={16} />
              </IconButton>
              <IconButton
                label='添加附件（演示）'
                onClick={() => setHint('附件为本地演示，未上传文件。')}
              >
                <MaterialIcon name='attach_file' size={16} />
              </IconButton>
            </div>
            <Button
              type='submit'
              size='icon'
              variant='brand'
              className='size-7 bg-secondary text-secondary-foreground hover:opacity-90'
              aria-label='发送'
            >
              <MaterialIcon name='send' size={14} />
            </Button>
          </div>
        </form>
        <div className='mt-2 flex items-center justify-between font-label-sm text-muted-foreground'>
          <span>本地演示 · 不调用写入接口</span>
          <span className='flex items-center gap-1'>
            <span className='size-1.5 rounded-full bg-status-success' />
            安全运行中
          </span>
        </div>
      </footer>
    </aside>
  )
}

function NavThread() {
  return (
    <div id='copilot-nav' className='flex scroll-mt-3 flex-col gap-4'>
      <UserBlock>
        我要给李文博添加一个可以看审计日志但不能删角色的权限，去哪个页面弄？
      </UserBlock>
      <AssistantBlock>
        <p className='font-body-sm text-on-surface'>
          已为您精确定位到最佳业务办理入口，并检查了您的操作授权：
        </p>
        <div className='flex flex-col gap-2.5 rounded-xl border border-border bg-surface-container-lowest p-3.5 shadow-sm'>
          <div className='flex items-center justify-between gap-2'>
            <p className='flex items-center gap-1.5 font-body-md-medium text-on-surface'>
              <MaterialIcon name='badge' size={16} className='text-secondary' />
              角色与权限 · 功能授权
            </p>
            <Badge tone='success'>您拥有授权权限</Badge>
          </div>
          <div className='flex flex-col gap-1 rounded-lg bg-muted p-2 font-label-sm text-on-surface-variant'>
            <p className='flex items-center gap-1 text-muted-foreground'>
              <MaterialIcon name='turn_right' size={14} />
              路径：系统管理 ➔ 角色与权限 ➔ 审计日志查看
            </p>
            <p>
              推荐角色方案：绑定预设角色{' '}
              <code className='rounded bg-surface-container-high px-1 py-0.5 font-code-sm text-on-surface'>
                SEC_AUDITOR
              </code>
              （包含日志读取，默认排除角色修改与删除权限）。
            </p>
          </div>
          <Link
            to='/system/roles'
            className='inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-secondary font-label-sm text-secondary-foreground'
          >
            一键直达该页面办理
            <MaterialIcon name='arrow_forward' size={14} />
          </Link>
        </div>
        <div className='flex items-start gap-1.5 rounded-xl border border-secondary/20 bg-secondary-fixed/50 p-2.5 font-label-sm text-on-secondary-fixed'>
          <MaterialIcon name='info' size={16} className='mt-0.5 text-secondary' />
          <span>
            也可以在后台预填授权。当前为本地演示，不会调出真实弹窗。
          </span>
        </div>
      </AssistantBlock>
    </div>
  )
}

function AssistantBlock({ children }: { children: ReactNode }) {
  return (
    <div className='flex items-start gap-2.5'>
      <span className='mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground'>
        <MaterialIcon name='robot_2' size={14} />
      </span>
      <div className='flex min-w-0 max-w-[92%] flex-1 flex-col gap-2'>{children}</div>
    </div>
  )
}

function TextBubble({ children }: { children: ReactNode }) {
  return (
    <div className='rounded-2xl rounded-tl-sm border border-border bg-muted px-3.5 py-3 font-body-sm leading-relaxed text-on-surface'>
      {children}
    </div>
  )
}

function UserBlock({ children }: { children: ReactNode }) {
  return (
    <div className='flex items-start justify-end gap-2'>
      <div className='max-w-[85%] rounded-2xl rounded-tr-sm bg-secondary px-3 py-2.5 font-body-sm leading-relaxed text-secondary-foreground shadow-sm'>
        {children}
      </div>
      <span className='mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-muted font-label-sm text-on-surface'>
        管
      </span>
    </div>
  )
}

function IntentChip({
  active,
  children,
  onClick,
}: {
  active: boolean
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className={cn(
        'shrink-0 rounded-md px-2 py-0.5 font-label-sm whitespace-nowrap',
        active
          ? 'bg-secondary-fixed font-medium text-on-secondary-fixed'
          : 'bg-muted text-on-surface-variant hover:bg-surface-container'
      )}
    >
      {children}
    </button>
  )
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type='button'
      aria-label={label}
      title={label}
      onClick={onClick}
      className='inline-flex size-8 shrink-0 items-center justify-center rounded-md p-0 text-muted-foreground hover:bg-muted hover:text-on-surface'
    >
      {children}
    </button>
  )
}
