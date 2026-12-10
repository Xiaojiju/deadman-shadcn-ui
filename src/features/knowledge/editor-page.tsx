import { useMemo, useRef, useState, type RefObject } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { DOC_SOURCE } from '@/features/knowledge/demo-data'

type Mode = 'wysiwyg' | 'markdown' | 'split'

export function KnowledgeEditorPage() {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>('split')
  const [source, setSource] = useState(DOC_SOURCE)
  const [title, setTitle] = useState(
    'Spring Boot 3.x 企业级微服务开发脚手架与代码规范'
  )
  const [note, setNote] = useState('已同步 15:42:08 · 自动保存')
  const [heading, setHeading] = useState('2')
  const [outlineQuery, setOutlineQuery] = useState('')
  const [cursorLine, setCursorLine] = useState(0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const outline = useMemo(() => outlineFrom(source), [source])
  const html = useMemo(() => renderMarkdown(source), [source])
  const filteredOutline = outline.filter((item) =>
    item.title.toLowerCase().includes(outlineQuery.trim().toLowerCase())
  )
  const activeIndex = outline.reduce(
    (found, item, index) => (item.line <= cursorLine ? index : found),
    0
  )
  const plain = source.replace(/[#>*`!-]/g, '').replace(/\s+/g, '')

  function write(next: string) {
    setSource(next)
    setNote('本地有未保存修改 · 未写入服务器')
  }

  function apply(
    mutator: (
      value: string,
      start: number,
      end: number
    ) => {
      next: string
      cursor: number
    }
  ) {
    const el = textareaRef.current
    const start = el?.selectionStart ?? source.length
    const end = el?.selectionEnd ?? source.length
    const { next, cursor } = mutator(source, start, end)
    write(next)
    requestAnimationFrame(() => {
      const target = textareaRef.current
      if (!target) return
      target.focus()
      target.setSelectionRange(cursor, cursor)
      syncCursor(target, next)
    })
  }

  function syncCursor(el: HTMLTextAreaElement, value = source) {
    const line = value.slice(0, el.selectionStart).split('\n').length - 1
    setCursorLine(line)
  }

  return (
    <div className='flex flex-col gap-space-md'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <Link
          to='/knowledge'
          className='inline-flex items-center gap-1 font-body-sm text-on-surface hover:text-secondary'
        >
          <MaterialIcon name='arrow_back' size={16} />
          返回知识空间 · 产研技术与微服务架构规范库
        </Link>
        <div className='flex flex-wrap items-center gap-2'>
          <span className='inline-flex items-center gap-1 rounded-full bg-status-success-bg-light px-2.5 py-1 font-label-sm text-status-success'>
            <span className='size-1.5 rounded-full bg-status-success' />
            {note}
          </span>
          <DemoMark />
          <Button
            variant='outline'
            size='sm'
            disabled
            title={t('common.unsupported')}
          >
            <MaterialIcon name='history' size={16} />
            历史版本
          </Button>
          <Button
            variant='outline'
            size='sm'
            onClick={() =>
              setNote(`草稿已保存在本地演示 ${clock()} · 未写入服务器`)
            }
          >
            <MaterialIcon name='save' size={16} />
            存为草稿
          </Button>
          <Button
            size='sm'
            onClick={() =>
              setNote(
                '送审动作仅在本地演示中记录，未调用审批接口，无审核结果。'
              )
            }
          >
            <MaterialIcon name='send' size={16} />
            {t('knowledge.submitReview')}
          </Button>
        </div>
      </div>

      <section className='rounded-xl border border-border-light/70 bg-surface-container-lowest p-space-md shadow-xs'>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div className='min-w-0 flex-1'>
            <div className='flex flex-wrap items-center gap-2'>
              <span className='inline-flex items-center gap-1 rounded-full bg-status-warning-bg-light px-2 py-0.5 font-label-sm text-status-warning'>
                <MaterialIcon name='lock' size={14} />
                L2 部门受控
              </span>
              <span className='rounded-full bg-secondary-fixed px-2 py-0.5 font-label-sm text-on-secondary-fixed'>
                {t('knowledge.reviewPending')}
              </span>
              <span className='rounded bg-surface-subtle-light px-2 py-0.5 font-code-sm text-foreground-muted-light'>
                v2.4.0 (2026-10-18)
              </span>
              <span className='rounded bg-surface-container-low px-2 py-0.5 font-label-sm text-secondary'>
                Master 分支
              </span>
            </div>
            <input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value)
                setNote('标题修改只留在本地演示')
              }}
              aria-label='文档标题'
              className='mt-2 w-full bg-transparent font-headline-lg tracking-tight text-on-surface outline-none'
            />
            <div className='mt-2 flex flex-wrap items-center gap-x-space-md gap-y-1 font-body-sm text-foreground-muted-light'>
              <span className='inline-flex items-center gap-1'>
                <MaterialIcon name='person' size={15} />
                维护人：
                <strong className='font-medium text-on-surface'>
                  张三 · 基础架构组
                </strong>
              </span>
              <span className='inline-flex items-center gap-1'>
                <MaterialIcon name='description' size={15} />
                字数与字符统计：
                <strong className='font-medium text-on-surface'>
                  {plain.length.toLocaleString()} 字
                </strong>
              </span>
              <span className='inline-flex items-center gap-1'>
                <MaterialIcon name='visibility' size={15} />
                阅读热度：1,420 次
              </span>
              <span className='inline-flex items-center gap-1 text-status-success'>
                <MaterialIcon name='verified' size={15} />
                {t('knowledge.noReviewResult')}
              </span>
            </div>
          </div>
          <div className='flex flex-wrap gap-1 rounded-lg bg-surface-subtle-light p-1'>
            <ModeChip
              active={mode === 'wysiwyg'}
              onClick={() => setMode('wysiwyg')}
              icon='edit_note'
            >
              富文本 WYSIWYG
            </ModeChip>
            <ModeChip
              active={mode === 'markdown'}
              onClick={() => setMode('markdown')}
              icon='code'
            >
              Markdown 纯文本
            </ModeChip>
            <ModeChip
              active={mode === 'split'}
              onClick={() => setMode('split')}
              icon='vertical_split'
            >
              实时双屏对比
            </ModeChip>
          </div>
        </div>
      </section>

      <div className='grid items-start gap-space-md lg:grid-cols-[220px_minmax(0,1fr)]'>
        <aside className='rounded-xl border border-border-light/70 bg-surface-container-lowest p-space-md shadow-xs'>
          <div className='mb-2 flex items-center justify-between'>
            <h2 className='font-headline-sm'>文档大纲与章节定位</h2>
            <span className='font-label-sm text-foreground-muted-light'>
              {outline.length} 章节
            </span>
          </div>
          <label className='relative mb-2 block'>
            <MaterialIcon
              name='search'
              size={14}
              className='pointer-events-none absolute top-2 left-2 text-foreground-muted-light'
            />
            <input
              value={outlineQuery}
              onChange={(event) => setOutlineQuery(event.target.value)}
              placeholder='搜索章节 / 锚点标签'
              className='h-8 w-full rounded-lg border border-input bg-transparent pr-2 pl-7 font-label-sm outline-none'
            />
          </label>
          {filteredOutline.length === 0 ? (
            <EmptyPanel
              dense
              icon='format_list_bulleted'
              title='大纲里还没有章节'
              description='在正文写入 Markdown 标题后，章节会列在这个窗格里。'
            />
          ) : (
            <ul className='space-y-0.5'>
              {filteredOutline.map((item) => {
                const index = outline.indexOf(item)
                return (
                  <li key={`${item.line}-${item.title}`}>
                    <button
                      type='button'
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-lg py-1.5 text-left font-body-sm',
                        index === activeIndex
                          ? 'bg-secondary-fixed text-on-secondary-fixed'
                          : 'text-on-surface-variant hover:bg-surface-container-low'
                      )}
                      style={{
                        paddingLeft: `${(item.level - 1) * 10 + 8}px`,
                        paddingRight: 8,
                      }}
                      onClick={() =>
                        jumpToLine(textareaRef.current, source, item.line)
                      }
                    >
                      <span className='truncate'>{item.title}</span>
                      <span className='shrink-0 font-code-sm text-[10px] opacity-70'>
                        L{item.line + 1}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <p className='mt-3 font-label-sm text-foreground-muted-light'>
            快捷键导航　J / K 切换章节
          </p>
        </aside>

        <div className='min-w-0 space-y-space-sm'>
          <div className='flex flex-wrap items-center gap-1 rounded-xl bg-surface-container-lowest p-1 shadow-sm'>
            <Select
              value={heading}
              onValueChange={(level) => {
                setHeading(level)
                apply((value, start, end) =>
                  applyHeading(value, start, end, Number(level))
                )
              }}
            >
              <SelectTrigger className='h-8 w-33 border-0 bg-transparent shadow-none'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='1'>H1 一级标题</SelectItem>
                <SelectItem value='2'>H2 二级标题</SelectItem>
                <SelectItem value='3'>H3 三级标题</SelectItem>
              </SelectContent>
            </Select>
            <ToolButton
              name='format_bold'
              label='加粗'
              onClick={() =>
                apply((value, start, end) =>
                  wrap(value, start, end, '**', '**')
                )
              }
            />
            <ToolButton
              name='format_italic'
              label='斜体'
              onClick={() =>
                apply((value, start, end) => wrap(value, start, end, '*', '*'))
              }
            />
            <ToolButton
              name='link'
              label='链接'
              onClick={() =>
                apply((value, start, end) =>
                  wrap(value, start, end, '[', '](https://)')
                )
              }
            />
            <ToolButton
              name='code'
              label='行内代码'
              onClick={() =>
                apply((value, start, end) => wrap(value, start, end, '`', '`'))
              }
            />
            <ToolButton
              name='format_list_bulleted'
              label='无序列表'
              onClick={() =>
                apply((value, start, end) =>
                  prefixLines(value, start, end, '- ')
                )
              }
            />
            <ToolButton
              name='format_list_numbered'
              label='有序列表'
              onClick={() =>
                apply((value, start, end) =>
                  prefixLines(value, start, end, '1. ')
                )
              }
            />
            <ToolButton
              name='format_quote'
              label='引用'
              onClick={() =>
                apply((value, start, end) =>
                  prefixLines(value, start, end, '> ')
                )
              }
            />
            <ToolButton
              name='table_chart'
              label='表格'
              onClick={() =>
                apply((value, start, end) => insertTable(value, start, end))
              }
            />
            <ToolButton
              name='image'
              label='图片占位'
              onClick={() =>
                apply((value, start, end) =>
                  insertSnippet(value, start, end, '\n![示意图](本地演示)\n')
                )
              }
            />
            <button
              type='button'
              className='ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 font-label-sm text-secondary hover:bg-secondary-fixed/40'
              onClick={() => setNote('AI 规范润色只在本地标记，未调用模型。')}
            >
              <MaterialIcon name='auto_awesome' size={16} />
              AI 规范润色助手
            </button>
          </div>

          <div
            className={cn(
              'grid gap-space-md',
              mode === 'split' ? 'xl:grid-cols-2' : 'grid-cols-1'
            )}
          >
            {mode !== 'wysiwyg' ? (
              <SourcePane
                source={source}
                textareaRef={textareaRef}
                onChange={write}
                onSelect={(el) => syncCursor(el)}
              />
            ) : (
              <section className='overflow-hidden rounded-xl border border-border-light/70 bg-surface-container-lowest shadow-xs'>
                <div className='border-b border-border-light px-space-md py-2 font-label-sm text-foreground-muted-light'>
                  WYSIWYG · 编辑下方 Markdown 源文，右侧规则仍以本地预览为准
                </div>
                <textarea
                  ref={textareaRef}
                  value={source}
                  onChange={(event) => write(event.target.value)}
                  onSelect={(event) => syncCursor(event.currentTarget)}
                  className='min-h-130 w-full resize-y bg-transparent p-space-md font-body-sm leading-7 outline-none'
                />
              </section>
            )}
            {mode !== 'markdown' ? (
              <section className='rounded-xl border border-border-light/70 bg-surface-container-lowest p-space-md shadow-xs'>
                <div className='mb-3 flex items-center justify-between font-label-sm text-foreground-muted-light'>
                  <span>LIVE PREVIEW (HTML)</span>
                  <span className='inline-flex items-center gap-1 text-status-success'>
                    <MaterialIcon name='check_circle' size={14} />
                    {t('knowledge.localPreview')}
                  </span>
                </div>
                {source.trim() ? (
                  <article
                    className='space-y-3 font-body-sm [&_h1]:font-headline-lg [&_h2]:font-headline-sm [&_h3]:font-body-md-medium [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-5'
                    onClick={(event) => {
                      const button = (event.target as HTMLElement).closest(
                        'button[data-copy]'
                      )
                      const payload = button?.getAttribute('data-copy')
                      if (!payload) return
                      void navigator.clipboard?.writeText(
                        decodeURIComponent(payload)
                      )
                      setNote('代码块已复制到剪贴板 · 仍是本地演示文稿')
                    }}
                    dangerouslySetInnerHTML={{ __html: html }}
                  />
                ) : (
                  <EmptyPanel
                    dense
                    icon='article'
                    title='预览窗格是空的'
                    description='源文清空后这里不会消失。写回 Markdown，实时预览会重新出现。'
                  />
                )}
              </section>
            ) : null}
          </div>
        </div>
      </div>

      <footer className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-light bg-surface-container-lowest px-4 py-3 font-label-sm text-foreground-muted-light shadow-xs'>
        <div className='flex flex-wrap items-center gap-3'>
          <span className='inline-flex items-center gap-1.5 text-on-surface'>
            <MaterialIcon name='shield' size={16} className='text-secondary' />
            最后审核人：架构委员会 (Arch-Board) · 工单 #REQ-20261018-092 已归档
          </span>
          <span className='text-border-light'>|</span>
          <span className='inline-flex items-center gap-1'>
            <MaterialIcon name='watermark' size={16} />
            DLP 密级水印防截屏已挂载：EMP-0012 (2026-10-18)
          </span>
        </div>
        <div className='flex flex-wrap items-center gap-4'>
          <span className='inline-flex items-center gap-2 rounded-full bg-surface-subtle-light px-2.5 py-1 text-on-surface'>
            <span className='flex -space-x-1.5'>
              <span className='inline-flex size-5 items-center justify-center rounded-full bg-secondary text-[10px] text-on-secondary'>
                王
              </span>
              <span className='inline-flex size-5 items-center justify-center rounded-full bg-status-warning text-[10px] text-on-secondary'>
                李
              </span>
            </span>
            王工、李架构师正在协同
          </span>
          <span className='hidden items-center gap-2 md:flex'>
            <Kbd>⌘ S</Kbd>保存
            <Kbd>⌘ K</Kbd>内链
            <Kbd>⌘ /</Kbd>润色
          </span>
        </div>
      </footer>
    </div>
  )
}

function SourcePane({
  source,
  textareaRef,
  onChange,
  onSelect,
}: {
  source: string
  textareaRef: RefObject<HTMLTextAreaElement | null>
  onChange: (value: string) => void
  onSelect: (el: HTMLTextAreaElement) => void
}) {
  const lines = source.split('\n')
  return (
    <section className='overflow-hidden rounded-xl border border-border-light/70 bg-surface-container-lowest shadow-xs'>
      <div className='flex items-center justify-between border-b border-border-light px-space-md py-2 font-label-sm text-foreground-muted-light'>
        <span>MARKDOWN SOURCE · Spring-Boot-3-Spec.md</span>
        <span>UTF-8 · Tab: 2 · {lines.length} 行</span>
      </div>
      <div className='grid grid-cols-[2.75rem_minmax(0,1fr)]'>
        <div
          aria-hidden
          className='border-r border-border-light/70 bg-surface-subtle-light/50 py-3 pr-2 text-right font-mono text-[13px] leading-6 text-foreground-muted-light select-none'
        >
          {lines.map((_, index) => (
            <div key={index}>{String(index + 1).padStart(2, '0')}</div>
          ))}
        </div>
        <textarea
          ref={textareaRef}
          value={source}
          wrap='off'
          onChange={(event) => onChange(event.target.value)}
          onSelect={(event) => onSelect(event.currentTarget)}
          onKeyUp={(event) => onSelect(event.currentTarget)}
          onClick={(event) => onSelect(event.currentTarget)}
          className='min-h-130 w-full resize-y bg-transparent px-3 py-3 font-mono text-[13px] leading-6 outline-none'
        />
      </div>
    </section>
  )
}

function Kbd({ children }: { children: string }) {
  return (
    <kbd className='rounded border border-border-light bg-surface-subtle-light px-1.5 py-0.5 font-code-sm text-[11px] text-on-surface'>
      {children}
    </kbd>
  )
}

function ToolButton({
  name,
  label,
  onClick,
}: {
  name: string
  label: string
  onClick: () => void
}) {
  return (
    <button
      type='button'
      className='inline-flex size-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low'
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <MaterialIcon name={name} size={18} />
    </button>
  )
}

function ModeChip({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean
  onClick: () => void
  icon: string
  children: string
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-label-sm',
        active
          ? 'bg-surface-container-lowest text-on-surface shadow-xs'
          : 'text-on-surface-variant hover:bg-surface-container-low'
      )}
    >
      <MaterialIcon name={icon} size={16} />
      {children}
    </button>
  )
}

function clock() {
  return new Date().toLocaleTimeString('zh-CN', { hour12: false })
}

function wrap(
  value: string,
  start: number,
  end: number,
  before: string,
  after: string
) {
  const selected = value.slice(start, end) || '文本'
  const next =
    value.slice(0, start) + before + selected + after + value.slice(end)
  return {
    next,
    cursor: start + before.length + selected.length + after.length,
  }
}

function applyHeading(
  value: string,
  start: number,
  end: number,
  level: number
) {
  const lineStart = value.lastIndexOf('\n', start - 1) + 1
  const lineEndIndex = value.indexOf('\n', end)
  const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex
  const line = value.slice(lineStart, lineEnd).replace(/^#{1,6}\s*/, '')
  const headingText = `${'#'.repeat(level)} ${line || '标题'}`
  const next = value.slice(0, lineStart) + headingText + value.slice(lineEnd)
  return { next, cursor: lineStart + headingText.length }
}

function prefixLines(
  value: string,
  start: number,
  end: number,
  prefix: string
) {
  const lineStart = value.lastIndexOf('\n', start - 1) + 1
  const block = value.slice(lineStart, end)
  const replaced = block
    .split('\n')
    .map((line) => (line.startsWith(prefix) ? line : prefix + line))
    .join('\n')
  const next = value.slice(0, lineStart) + replaced + value.slice(end)
  return { next, cursor: lineStart + replaced.length }
}

function insertTable(value: string, start: number, end: number) {
  return insertSnippet(
    value,
    start,
    end,
    '\n\n| 列 1 | 列 2 | 列 3 |\n| --- | --- | --- |\n|  |  |  |\n\n'
  )
}

function insertSnippet(
  value: string,
  start: number,
  end: number,
  snippet: string
) {
  const next = value.slice(0, start) + snippet + value.slice(end)
  return { next, cursor: start + snippet.length }
}

function outlineFrom(source: string) {
  const items: { title: string; level: number; line: number }[] = []
  source.split('\n').forEach((line, index) => {
    const match = /^(#{1,6})\s+(.+)$/.exec(line.trim())
    if (match) {
      items.push({ title: match[2], level: match[1].length, line: index })
    }
  })
  return items
}

function jumpToLine(
  el: HTMLTextAreaElement | null,
  source: string,
  line: number
) {
  if (!el) return
  const lines = source.split('\n')
  let offset = 0
  for (let i = 0; i < line; i += 1) offset += (lines[i]?.length ?? 0) + 1
  el.focus()
  el.setSelectionRange(offset, offset + (lines[line]?.length ?? 0))
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 本地预览：代码块、架构引用和 warning 提示块按编辑器画布着色，不请求渲染服务。 */
function renderMarkdown(source: string) {
  const lines = source.split('\n')
  const out: string[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim() || 'text'
      const buf: string[] = []
      i += 1
      while (i < lines.length && !lines[i].startsWith('```')) {
        buf.push(lines[i])
        i += 1
      }
      const raw = buf.join('\n')
      out.push(
        `<div class="overflow-hidden rounded-lg bg-inverse-surface text-inverse-on-surface"><div class="flex items-center justify-between px-3 py-1.5 font-label-sm text-[11px] text-inverse-on-surface/70"><span>${escapeHtml(lang.toUpperCase())}</span><button type="button" data-copy="${encodeURIComponent(raw)}" class="inline-flex items-center gap-1">复制</button></div><pre class="overflow-auto px-3 pb-3 font-code-sm text-status-success"><code>${escapeHtml(raw)}</code></pre></div>`
      )
      i += 1
      continue
    }
    if (line.startsWith('!!! warning')) {
      const title = /"([^"]+)"/.exec(line)?.[1] ?? '提示'
      const buf: string[] = []
      i += 1
      while (i < lines.length && lines[i].trim() !== '') {
        buf.push(lines[i])
        i += 1
      }
      out.push(
        `<div class="flex items-start gap-2 rounded-lg border border-status-warning/20 bg-status-warning-bg-light p-3"><div><div class="font-body-md-medium text-on-surface">${escapeHtml(title)}</div><p class="mt-1 leading-relaxed text-on-surface-variant">${inline(buf.join(' '))}</p></div></div>`
      )
      continue
    }
    if (line.trim().startsWith('|') && lines[i + 1]?.trim().includes('|')) {
      const rows: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(lines[i])
        i += 1
      }
      out.push(renderTable(rows))
      continue
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line)
    if (heading) {
      const level = heading[1].length
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`)
      i += 1
      continue
    }
    if (line.startsWith('> ')) {
      const buf: string[] = []
      while (i < lines.length && lines[i].startsWith('> ')) {
        buf.push(lines[i].slice(2))
        i += 1
      }
      out.push(
        `<div class="rounded-lg border border-secondary/15 bg-secondary-fixed/40 p-3 text-on-surface">${inline(buf.join(' '))}</div>`
      )
      continue
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(/^\s*[-*]\s+/, ''))}</li>`)
        i += 1
      }
      out.push(`<ul>${items.join('')}</ul>`)
      continue
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`)
        i += 1
      }
      out.push(`<ol>${items.join('')}</ol>`)
      continue
    }
    if (line.trim() === '') {
      i += 1
      continue
    }
    out.push(`<p>${inline(line)}</p>`)
    i += 1
  }
  return out.join('')
}

function renderTable(rows: string[]) {
  const cells = (row: string) =>
    row
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim())
  const filtered = rows.filter((row) => !/^\s*\|?[-:\s|]+$/.test(row))
  if (!filtered.length) return ''
  const head = cells(filtered[0])
  const data = filtered.slice(1).map(cells)
  return `<table class="w-full"><thead><tr>${head.map((cell) => `<th class="border border-border-light px-2 py-1">${inline(cell)}</th>`).join('')}</tr></thead><tbody>${data
    .map(
      (row) =>
        `<tr>${row.map((cell) => `<td class="border border-border-light px-2 py-1">${inline(cell)}</td>`).join('')}</tr>`
    )
    .join('')}</tbody></table>`
}

function inline(value: string) {
  let text = escapeHtml(value)
  text = text.replace(
    /`([^`]+)`/g,
    '<code class="rounded bg-surface-subtle-light px-1 font-code-sm text-secondary">$1</code>'
  )
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>')
  return text
}
