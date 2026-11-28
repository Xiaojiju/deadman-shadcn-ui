import { useMemo, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { DemoMark } from '@/components/business/demo-mark'
import { MaterialIcon } from '@/components/business/material-icon'

type Form = 'guide' | 'faq' | 'task' | 'nav'

function contextFrom(pathname?: string) {
  if (!pathname) return { title: '当前工作台', trail: '工作台' }
  if (pathname.startsWith('/system/users'))
    return { title: '用户管理', trail: '系统管理 / 用户管理' }
  if (pathname.startsWith('/system/departments'))
    return { title: '部门管理', trail: '系统管理 / 部门管理' }
  if (pathname.startsWith('/process'))
    return { title: '流程中心', trail: '流程中心 / 采购流编排' }
  if (pathname.startsWith('/knowledge'))
    return { title: '企业知识库', trail: '知识库 / 企业知识库' }
  if (pathname.startsWith('/system/roles'))
    return { title: '角色与权限', trail: '系统管理 / 角色与权限' }
  if (pathname.startsWith('/overview'))
    return { title: '系统概览', trail: '工作台 / 系统概览' }
  return { title: '当前页面', trail: pathname }
}

const FAQS = [
  {
    id: 'roles',
    icon: 'help',
    q: '如何为新入职同事批量分配角色？',
    form: 'guide' as const,
  },
  {
    id: 'admin',
    icon: 'lock_reset',
    q: '超级管理员账号为什么无法直接删除？',
    form: 'faq' as const,
  },
  {
    id: 'create',
    icon: 'auto_fix_high',
    q: '帮我给新入职的“张三”创建账号',
    form: 'task' as const,
  },
]

export const COPILOT_PANEL_WIDTH = 420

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
  const [form, setForm] = useState<Form>('guide')
  const [input, setInput] = useState('')
  const [note, setNote] = useState<string>()
  const [confirmed, setConfirmed] = useState(false)

  return (
    <aside
      aria-hidden={!open}
      className={cn(
        'fixed top-0 right-0 z-40 flex h-dvh w-[420px] max-w-[100vw] flex-col border-l border-border-light bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.06)] transition-transform duration-300 ease-out',
        open ? 'translate-x-0' : 'pointer-events-none translate-x-full'
      )}
    >
      <header className='flex shrink-0 items-start justify-between gap-3 border-b border-border-light px-5 py-4'>
        <div>
          <div className='flex items-center gap-2'>
            <span className='flex h-8 w-8 items-center justify-center rounded-lg bg-secondary-fixed text-on-secondary-fixed'>
              <MaterialIcon name='smart_toy' size={18} />
            </span>
            <div>
              <h2 className='font-headline-sm'>全能业务助手</h2>
              <p className='font-label-sm text-foreground-muted-light'>
                Copilot · 右侧固定面板
              </p>
            </div>
            <DemoMark />
          </div>
          <p className='mt-2 flex items-center gap-1 font-label-sm text-foreground-muted-light'>
            <MaterialIcon name='visibility' size={14} />
            感知当前所在：{ctx.trail}
          </p>
        </div>
        <div className='flex items-center gap-1'>
          <button
            type='button'
            className='rounded-md p-1 text-on-surface-variant hover:bg-surface-container-low'
            onClick={() => {
              setForm('guide')
              setConfirmed(false)
              setNote(undefined)
            }}
            aria-label='refresh'
          >
            <MaterialIcon name='refresh' size={18} />
          </button>
          <button
            type='button'
            className='rounded-md p-1 text-on-surface-variant hover:bg-surface-container-low'
            onClick={onClose}
            aria-label='close'
          >
            <MaterialIcon name='close' size={18} />
          </button>
        </div>
      </header>

      <div className='min-h-0 flex-1 space-y-space-md overflow-y-auto px-5 py-4'>
        {form === 'guide' ? (
          <>
            <div className='flex gap-3'>
              <span className='flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-secondary'>
                <MaterialIcon name='robot_2' size={18} />
              </span>
              <div className='rounded-xl bg-surface-container-low p-3 font-body-sm'>
                您好！我是您的系统业务向导 👋 检测到您正在「{ctx.title}
                」页面。无论是指南答疑、查询为什么某账号被冻结，还是帮您快捷开通新员工权限，直接告诉我即可！
              </div>
            </div>
            <div>
              <div className='mb-2 font-label-sm text-foreground-muted-light'>
                本页面用户常问问题：
              </div>
              <div className='space-y-1.5'>
                {FAQS.map((item) => (
                  <button
                    key={item.id}
                    type='button'
                    className='flex w-full items-center gap-2 rounded-xl border border-border-light px-3 py-2 text-left font-body-sm hover:bg-surface-container-low'
                    onClick={() => setForm(item.form)}
                  >
                    <MaterialIcon name={item.icon} size={18} />
                    <span className='flex-1'>{item.q}</span>
                    <MaterialIcon name='chevron_right' size={18} />
                  </button>
                ))}
              </div>
            </div>
            <div className='flex flex-wrap gap-1.5'>
              <Quick onClick={() => setForm('guide')}>🔍 本页功能怎么用</Quick>
              <Quick onClick={() => setForm('faq')}>❓ 报错排查</Quick>
              <Quick onClick={() => setForm('task')}>✨ 帮我操作</Quick>
              <Quick onClick={() => setForm('nav')}>🧭 直达导航</Quick>
            </div>
          </>
        ) : null}

        {form === 'faq' ? (
          <>
            <Bubble side='user'>
              为什么我刚才点击删除“新零售运营部”时，系统弹出红色错误无法删除？
            </Bubble>
            <Bubble>
              为您调取了系统审计与数据库依赖关系（演示说明），该部门当前受“组织完整性安全策略”保护：
              <ul className='mt-2 list-disc space-y-1 pl-4'>
                <li>该部门下仍有 14 位在职员工归属，不可直接注销。</li>
                <li>存在 2 笔进行中的审批流正以该部门主管作为审批人。</li>
              </ul>
              建议解决步骤：人员调动 ➔ 审批交接
            </Bubble>
            <div className='flex flex-wrap gap-2'>
              <Button variant='outline' size='sm'>
                查看该部14人名单
                <MaterialIcon name='open_in_new' size={14} />
              </Button>
              <Button size='sm' onClick={() => setForm('task')}>
                开始调动
              </Button>
            </div>
          </>
        ) : null}

        {form === 'task' ? (
          <>
            <Bubble side='user'>
              帮我把采购审批流程改一下，只要金额超过1万元，自动转交副总裁双人复核。
            </Bubble>
            <Bubble>
              已自动完成意图解析与规则映射，生成变更确认卡片。所有修改必须以确认卡片呈现，并且只有在你显式确认后才会请求后端（当前未连接流程接口）。
              <div className='mt-3 rounded-xl border border-border-light bg-surface-container-lowest p-3'>
                <div className='mb-1 font-body-md-medium'>
                  Function: update_approval_policy
                </div>
                <p className='font-body-sm text-on-surface-variant'>
                  原规则：金额 ≥ 10,000 ➔ 财务总监终审
                  <br />
                  新规则：金额 ≥ 10,000 ➔ 副总裁双人交叉复核
                </p>
                <p className='mt-2 font-label-sm text-status-success'>
                  权限矩阵与审批角色合法性校验通过（演示）
                </p>
              </div>
            </Bubble>
            <div className='flex flex-wrap gap-2'>
              <Button
                onClick={() => {
                  setConfirmed(true)
                  setNote('已在本地演示中记下确认，未调用系统 API。')
                }}
                disabled={confirmed}
              >
                <MaterialIcon name='offline_bolt' size={16} />
                确认应用并保存
              </Button>
              <Button variant='outline' onClick={() => setForm('guide')}>
                微调
              </Button>
            </div>
            {note ? (
              <p className='font-label-sm text-foreground-muted-light'>{note}</p>
            ) : null}
          </>
        ) : null}

        {form === 'nav' ? (
          <>
            <Bubble side='user'>
              我要给李文博添加一个可以看审计日志但不能删角色的权限，去哪个页面弄？
            </Bubble>
            <Bubble>
              已为您精确定位到最佳业务办理入口：
              <div className='mt-2 rounded-xl border border-border-light p-3'>
                <div className='font-body-md-medium'>
                  角色与权限 · 功能授权
                </div>
                <p className='font-body-sm text-on-surface-variant'>
                  路径：系统管理 ➔ 角色与权限 ➔ 审计日志查看
                  <br />
                  推荐角色方案：绑定预设角色
                  SEC_AUDITOR（演示建议，非服务器写入）。
                </p>
              </div>
            </Bubble>
            <Link
              to='/system/roles'
              className='inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 font-body-sm text-primary-foreground'
            >
              一键直达该页面办理
              <MaterialIcon name='arrow_forward' size={16} />
            </Link>
          </>
        ) : null}
      </div>

      <footer className='shrink-0 border-t border-border-light p-3'>
        <div className='flex items-center gap-1.5 rounded-xl border border-border-light bg-surface-subtle-light px-2 py-1.5'>
          <button type='button' className='p-1 text-on-surface-variant'>
            <MaterialIcon name='mic' size={18} />
          </button>
          <button type='button' className='p-1 text-on-surface-variant'>
            <MaterialIcon name='attach_file' size={18} />
          </button>
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                if (/流程|万元|审批/.test(input)) setForm('task')
                else if (/删除|错误|部门/.test(input)) setForm('faq')
                else if (/权限|审计|页面/.test(input)) setForm('nav')
                else setForm('guide')
                setInput('')
              }
            }}
            placeholder='支持自然语言输入 · 自动解析本页面'
            className='h-8 flex-1 bg-transparent font-body-sm outline-none'
          />
          <button
            type='button'
            className='rounded-lg p-1 text-on-surface-variant hover:bg-surface-container-low'
            onClick={() => {
              if (/流程|万元|审批/.test(input)) setForm('task')
              else if (/删除|错误|部门/.test(input)) setForm('faq')
              else if (/权限|审计|页面/.test(input)) setForm('nav')
              setInput('')
            }}
          >
            <MaterialIcon name='send' size={18} />
          </button>
        </div>
        <p className='mt-1 text-center font-label-sm text-foreground-muted-light'>
          本地演示助手 · 不会调用业务写入接口
        </p>
      </footer>
    </aside>
  )
}

function Bubble({
  children,
  side = 'bot',
}: {
  children: ReactNode
  side?: 'bot' | 'user'
}) {
  return (
    <div className={cn('flex gap-3', side === 'user' && 'justify-end')}>
      {side === 'bot' ? (
        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-container text-secondary'>
          <MaterialIcon name='robot_2' size={18} />
        </span>
      ) : null}
      <div
        className={cn(
          'max-w-[85%] rounded-xl p-3 font-body-sm',
          side === 'user'
            ? 'bg-secondary-fixed text-on-secondary-fixed'
            : 'bg-surface-container-low text-on-surface'
        )}
      >
        {children}
      </div>
    </div>
  )
}

function Quick({
  children,
  onClick,
}: {
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className='rounded-full border border-border-light px-2.5 py-1 font-label-sm hover:bg-surface-container-low'
    >
      {children}
    </button>
  )
}
