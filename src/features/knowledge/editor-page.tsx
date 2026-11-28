import { useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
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
import { SurfaceCard } from '@/components/business/surface-card'
import { DOC_SOURCE } from '@/features/knowledge/demo-data'

type Mode = 'wysiwyg' | 'markdown' | 'split'

export function KnowledgeEditorPage() {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>('split')
  const [source, setSource] = useState(DOC_SOURCE)
  const [note, setNote] = useState('本地演示 · 未写入服务器')
  const [heading, setHeading] = useState('2')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const outline = useMemo(() => outlineFrom(source), [source])
  const html = useMemo(() => renderMarkdown(source), [source])

  function apply(mutator: (value: string, start: number, end: number) => {
    next: string
    cursor: number
  }) {
    const el = textareaRef.current
    const start = el?.selectionStart ?? source.length
    const end = el?.selectionEnd ?? source.length
    const { next, cursor } = mutator(source, start, end)
    setSource(next)
    requestAnimationFrame(() => {
      const target = textareaRef.current
      if (!target) return
      target.focus()
      target.setSelectionRange(cursor, cursor)
    })
  }

  return (
    <div className='space-y-space-md'>
      <div className='flex flex-wrap items-start justify-between gap-3'>
        <div>
          <Link
            to='/knowledge'
            className='inline-flex items-center gap-1 font-body-sm text-secondary'
          >
            <MaterialIcon name='arrow_back' size={16} />
            返回知识空间 · 产研技术与微服务架构规范库
          </Link>
          <div className='mt-2 flex flex-wrap items-center gap-2'>
            <h1 className='font-headline-sm'>
              Spring Boot 3.x 企业级微服务开发脚手架与代码规范
            </h1>
            <Badge>🔒 L2 部门受控</Badge>
            <Badge>v2.4.0 (2026-10-18)</Badge>
            <Badge>{t('knowledge.reviewPending')}</Badge>
            <DemoMark />
          </div>
          <p className='mt-1 font-label-sm text-foreground-muted-light'>
            维护人：张三 · 基础架构组 ｜ 本地演示文稿 ｜{' '}
            {t('knowledge.noReviewResult')}
          </p>
        </div>
        <div className='flex flex-wrap gap-2'>
          <Button variant='outline' size='sm' disabled title={t('common.unsupported')}>
            <MaterialIcon name='history' size={16} />
            历史版本
          </Button>
          <Button
            variant='outline'
            size='sm'
            onClick={() => setNote('草稿已保存在本地演示，未写入服务器。')}
          >
            <MaterialIcon name='save' size={16} />
            {t('knowledge.saveDraft')}
          </Button>
          <Button
            size='sm'
            onClick={() =>
              setNote('送审动作仅在本地演示中记录，未调用审批接口，无审核结果。')
            }
          >
            <MaterialIcon name='send' size={16} />
            {t('knowledge.submitReview')}
          </Button>
        </div>
      </div>
      <p className='font-label-sm text-foreground-muted-light'>{note}</p>

      <div className='flex flex-wrap items-center gap-1 rounded-xl bg-surface-container-lowest p-1 shadow-sm'>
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
        <span className='mx-2 h-5 w-px bg-border-light' />
        <label className='inline-flex items-center gap-1 px-2 font-label-sm text-foreground-muted-light'>
          <span className='sr-only'>标题级别</span>
          <Select
            value={heading}
            onValueChange={(level) => {
              setHeading(level)
              apply((value, start, end) =>
                applyHeading(value, start, end, Number(level))
              )
            }}
          >
            <SelectTrigger className='h-8 w-[130px] border-0 bg-transparent shadow-none'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='1'>H1 一级标题</SelectItem>
              <SelectItem value='2'>H2 二级标题</SelectItem>
              <SelectItem value='3'>H3 三级标题</SelectItem>
            </SelectContent>
          </Select>
        </label>
        <ToolButton
          name='format_bold'
          label='加粗'
          onClick={() => apply((value, start, end) => wrap(value, start, end, '**', '**'))}
        />
        <ToolButton
          name='format_italic'
          label='斜体'
          onClick={() => apply((value, start, end) => wrap(value, start, end, '*', '*'))}
        />
        <ToolButton
          name='format_list_bulleted'
          label='无序列表'
          onClick={() => apply((value, start, end) => prefixLines(value, start, end, '- '))}
        />
        <ToolButton
          name='format_list_numbered'
          label='有序列表'
          onClick={() =>
            apply((value, start, end) => prefixLines(value, start, end, '1. '))
          }
        />
        <ToolButton
          name='table_chart'
          label='表格'
          onClick={() => apply((value, start, end) => insertTable(value, start, end))}
        />
      </div>

      <div className='grid gap-space-md lg:grid-cols-[220px_minmax(0,1fr)]'>
        <SurfaceCard className='p-space-md'>
          <h2 className='mb-2 font-headline-sm'>文档大纲与章节定位</h2>
          {outline.length === 0 ? (
            <EmptyPanel
              dense
              icon='format_list_bulleted'
              title='大纲里还没有章节'
              description='在正文写入 Markdown 标题后，章节会列在这个窗格里。'
            />
          ) : (
            <ul className='space-y-1'>
              {outline.map((item, index) => (
                <li key={`${item.line}-${item.title}`}>
                  <button
                    type='button'
                    className={cn(
                      'w-full rounded-lg px-2 py-1.5 text-left font-body-sm',
                      index === 0
                        ? 'bg-secondary-fixed text-on-secondary-fixed'
                        : 'text-on-surface-variant hover:bg-surface-container-low'
                    )}
                    style={{ paddingLeft: `${(item.level - 1) * 8 + 8}px` }}
                    onClick={() => jumpToLine(textareaRef.current, source, item.line)}
                  >
                    {item.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SurfaceCard>

        <div
          className={cn(
            'grid gap-space-md',
            mode === 'split' ? 'xl:grid-cols-2' : 'grid-cols-1'
          )}
        >
          {mode !== 'wysiwyg' ? (
            <SurfaceCard className='p-0'>
              <div className='flex items-center justify-between border-b border-border-light px-space-md py-2 font-label-sm text-foreground-muted-light'>
                <span>MARKDOWN SOURCE · Spring-Boot-3-Spec.md</span>
                <span>UTF-8 | Tab: 2</span>
              </div>
              <textarea
                ref={textareaRef}
                value={source}
                onChange={(event) => setSource(event.target.value)}
                className='min-h-[520px] w-full resize-y bg-transparent p-space-md font-mono text-[13px] leading-6 outline-none'
              />
            </SurfaceCard>
          ) : (
            <SurfaceCard className='p-0'>
              <div className='flex items-center justify-between border-b border-border-light px-space-md py-2 font-label-sm text-foreground-muted-light'>
                <span>WYSIWYG · 编辑下方 Markdown 源文</span>
              </div>
              <textarea
                ref={textareaRef}
                value={source}
                onChange={(event) => setSource(event.target.value)}
                className='min-h-[520px] w-full resize-y bg-transparent p-space-md font-body-sm leading-6 outline-none'
              />
            </SurfaceCard>
          )}
          {mode !== 'markdown' ? (
            <SurfaceCard className='p-space-md'>
              <div className='mb-3 flex items-center justify-between font-label-sm text-foreground-muted-light'>
                <span>LIVE PREVIEW</span>
                <span className='inline-flex items-center gap-1'>
                  <MaterialIcon name='info' size={14} />
                  {t('knowledge.localPreview')}
                </span>
              </div>
              {source.trim() ? (
                <article
                  className='prose-sm space-y-3 font-body-sm [&_h1]:font-headline-lg [&_h2]:font-headline-sm [&_h3]:font-body-md-medium [&_pre]:overflow-auto [&_pre]:rounded-lg [&_pre]:bg-surface-subtle-light [&_pre]:p-3 [&_pre]:font-code-sm [&_table]:w-full [&_td]:border [&_td]:border-border-light [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-border-light [&_th]:px-2 [&_th]:py-1'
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
            </SurfaceCard>
          ) : null}
        </div>
      </div>
    </div>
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
      className='inline-flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low'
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
          ? 'bg-secondary-fixed text-on-secondary-fixed'
          : 'text-on-surface-variant hover:bg-surface-container-low'
      )}
    >
      <MaterialIcon name={icon} size={16} />
      {children}
    </button>
  )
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
  return { next, cursor: start + before.length + selected.length + after.length }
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
  const heading = `${'#'.repeat(level)} ${line || '标题'}`
  const next = value.slice(0, lineStart) + heading + value.slice(lineEnd)
  return { next, cursor: lineStart + heading.length }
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
  const table =
    '\n\n| 列 1 | 列 2 | 列 3 |\n| --- | --- | --- |\n|  |  |  |\n\n'
  const next = value.slice(0, start) + table + value.slice(end)
  return { next, cursor: start + table.length }
}

function outlineFrom(source: string) {
  const items: { title: string; level: number; line: number }[] = []
  source.split('\n').forEach((line, index) => {
    const match = /^(#{1,6})\s+(.+)$/.exec(line.trim())
    if (match) {
      items.push({
        title: match[2],
        level: match[1].length,
        line: index,
      })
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
  for (let i = 0; i < line; i++) offset += lines[i].length + 1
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

function renderMarkdown(source: string) {
  const lines = source.split('\n')
  const out: string[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.startsWith('```')) {
      const buf: string[] = []
      i += 1
      while (i < lines.length && !lines[i].startsWith('```')) {
        buf.push(lines[i])
        i += 1
      }
      out.push(`<pre><code>${escapeHtml(buf.join('\n'))}</code></pre>`)
      i += 1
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
  return `<table><thead><tr>${head.map((cell) => `<th>${inline(cell)}</th>`).join('')}</tr></thead><tbody>${data
    .map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`
}

function inline(value: string) {
  let text = escapeHtml(value)
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>')
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>')
  return text
}

