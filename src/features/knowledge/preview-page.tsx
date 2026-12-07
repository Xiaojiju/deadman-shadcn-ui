import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import {
  CODE_DIFF,
  CONFIG_MATRIX,
  DIFF_BASES,
  DIFF_CURRENTS,
  DOC_HISTORY,
  DOC_OUTLINE,
  PROSE_DIFF,
  type DiffLine,
} from '@/features/knowledge/demo-data'

type Tab = 'preview' | 'diff' | 'history'

export function KnowledgePreviewPage() {
  const { t } = useTranslation()
  const [tab, setTab] = useState<Tab>('diff')
  const [baseId, setBaseId] = useState(DIFF_BASES[0].id)
  const [currentId, setCurrentId] = useState(DIFF_CURRENTS[0].id)
  const [layout, setLayout] = useState<'side' | 'stack'>('side')
  const [hideBlank, setHideBlank] = useState(false)
  const [picked, setPicked] = useState(DOC_HISTORY[0].ver)
  const base = DIFF_BASES.find((item) => item.id === baseId) ?? DIFF_BASES[0]
  const current = DIFF_CURRENTS.find((item) => item.id === currentId) ?? DIFF_CURRENTS[0]
  const leftLines = hideBlank
    ? CODE_DIFF.left.filter((line) => line.text.trim() !== '')
    : CODE_DIFF.left
  const rightLines = hideBlank
    ? CODE_DIFF.right.filter((line) => line.text.trim() !== '')
    : CODE_DIFF.right

  return (
    <div className='space-y-space-md'>
      <header className='space-y-space-md rounded-lg bg-surface-container-lowest p-space-md shadow-xs'>
        <div className='flex flex-col justify-between gap-space-md lg:flex-row lg:items-center'>
          <div className='space-y-space-xs'>
            <div className='flex flex-wrap items-center gap-space-sm font-body-sm text-foreground-muted-light'>
              <Link
                to='/knowledge'
                className='inline-flex items-center gap-1 font-body-md-medium text-on-surface hover:text-secondary'
              >
                <MaterialIcon name='arrow_back' size={16} />
                返回知识空间
              </Link>
              <span>·</span>
              <span>产研技术与微服务架构规范库</span>
              <DemoMark />
            </div>
            <div className='flex flex-wrap items-center gap-space-sm pt-0.5'>
              <h1 className='font-headline-lg tracking-tight text-on-surface'>
                Spring Boot 3.x 企业级微服务开发脚手架与代码规范
              </h1>
              <span className='inline-flex items-center gap-1 rounded-full bg-status-warning-bg-light px-2 py-0.5 font-label-sm font-medium text-status-warning'>
                <span className='size-1.5 rounded-full bg-status-warning' />
                L2 部门受控
              </span>
              <span className='inline-flex items-center gap-1 rounded-full bg-status-success-bg-light px-2 py-0.5 font-label-sm font-medium text-status-success'>
                <span className='size-1.5 rounded-full bg-status-success' />
                已发布生效
              </span>
              <span className='rounded bg-surface-subtle-light px-2 py-0.5 font-code-sm text-foreground-muted-light'>
                v2.4.0 (2026-10-18)
              </span>
            </div>
            <div className='flex flex-wrap items-center gap-x-space-md gap-y-1 font-body-sm text-foreground-muted-light'>
              <span className='inline-flex items-center gap-1'>
                <MaterialIcon name='person' size={15} />
                维护人：
                <strong className='font-medium text-on-surface'>张三 (架构组)</strong>
              </span>
              <span className='inline-flex items-center gap-1'>
                <MaterialIcon name='description' size={15} />
                字数：14,820 字
              </span>
              <span className='inline-flex items-center gap-1'>
                <MaterialIcon name='visibility' size={15} />
                阅读热度：1,420 次
              </span>
              <span className='inline-flex items-center gap-1'>
                <MaterialIcon name='verified_user' size={15} />
                基线安全审计已通过 · {t('knowledge.noReviewResult')}
              </span>
            </div>
          </div>
          <div className='flex flex-wrap items-center gap-2 self-start lg:self-center'>
            <Button variant='secondary' size='sm' disabled title={t('common.unsupported')}>
              <MaterialIcon name='download' size={16} /> 导出
            </Button>
            <Button variant='secondary' size='sm'>
              <MaterialIcon name='share' size={16} /> 分享只读
            </Button>
            <Button
              variant='secondary'
              size='sm'
              className='text-status-destructive hover:bg-status-destructive-bg-light'
            >
              <MaterialIcon name='history' size={16} /> 回滚至该版本
            </Button>
            <Link
              to='/knowledge/editor'
              className='inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 font-label-md text-primary-foreground shadow-xs'
            >
              <MaterialIcon name='edit_square' size={18} />
              {t('knowledge.editDraft')}
            </Link>
          </div>
        </div>
        <div className='flex flex-col justify-between gap-space-sm border-t border-border-light/40 pt-space-xs sm:flex-row sm:items-center'>
          <div className='inline-flex rounded-lg bg-surface-subtle-light p-1'>
            {(
              [
                ['preview', `${t('knowledge.tabPreview')} (Preview)`],
                ['diff', `${t('knowledge.tabDiff')} (Version Diff)`],
                ['history', `${t('knowledge.tabHistory')} (Changelog)`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type='button'
                onClick={() => setTab(id)}
                className={cn(
                  'rounded-md px-3.5 py-1 font-label-md',
                  tab === id
                    ? 'bg-surface-container-lowest font-medium text-on-surface shadow-xs'
                    : 'text-foreground-muted-light hover:text-on-surface'
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className='flex items-center gap-space-sm font-body-sm text-foreground-muted-light'>
            <span className='inline-flex items-center gap-1'>
              <MaterialIcon name='lock' size={16} />
              协同锁状态：开放编辑
            </span>
            <span className='hidden md:inline'>·</span>
            <span className='hidden font-code-sm md:inline'>SHA: {current.sha}</span>
          </div>
        </div>
      </header>

      {tab === 'diff' ? (
        <section className='rounded-lg bg-surface-container-lowest p-space-md shadow-xs'>
          {/* 版本下拉只切换本地对照标签，差异正文仍是画布样例 */}
          <div className='flex flex-col justify-between gap-space-md xl:flex-row xl:items-center'>
            <div className='flex flex-1 flex-wrap items-center gap-space-sm'>
              <VersionSelect
                label='基准版本 (Base)'
                value={baseId}
                options={DIFF_BASES}
                onChange={setBaseId}
              />
              <MaterialIcon
                name='arrow_forward'
                size={20}
                className='hidden text-foreground-muted-light sm:inline'
              />
              <VersionSelect
                label='对比版本 (Current)'
                value={currentId}
                options={DIFF_CURRENTS}
                onChange={setCurrentId}
              />
            </div>
            <div className='flex flex-wrap items-center gap-2 font-label-sm'>
              <span className='rounded-full bg-status-success-bg-light px-2 py-0.5 text-status-success'>
                + 48 行新增
              </span>
              <span className='rounded-full bg-status-destructive-bg-light px-2 py-0.5 text-status-destructive'>
                - 16 行删除
              </span>
              <span className='rounded-full bg-status-warning-bg-light px-2 py-0.5 text-status-warning'>
                ~ 12 行修改
              </span>
              <button
                type='button'
                className={cn(
                  'rounded-lg px-2 py-1',
                  layout === 'side'
                    ? 'bg-secondary-fixed text-on-secondary-fixed'
                    : 'bg-surface-subtle-light text-foreground-muted-light'
                )}
                onClick={() => setLayout('side')}
              >
                左右并排
              </button>
              <button
                type='button'
                className={cn(
                  'rounded-lg px-2 py-1',
                  layout === 'stack'
                    ? 'bg-secondary-fixed text-on-secondary-fixed'
                    : 'bg-surface-subtle-light text-foreground-muted-light'
                )}
                onClick={() => setLayout('stack')}
              >
                统一列内
              </button>
              <label className='inline-flex items-center gap-1 text-foreground-muted-light'>
                <Checkbox
                  checked={hideBlank}
                  onCheckedChange={(next) => setHideBlank(next === true)}
                />
                隐藏空白字符
              </label>
            </div>
          </div>
        </section>
      ) : null}

      <div className='grid items-start gap-space-md lg:grid-cols-[240px_minmax(0,1fr)]'>
        <aside className='rounded-lg bg-surface-container-lowest p-space-md shadow-xs'>
          <h2 className='font-headline-sm'>文档大纲与差异点</h2>
          <p className='mb-2 font-label-sm text-foreground-muted-light'>
            共 {DOC_OUTLINE.length} 章节 · 3 处核心变更
          </p>
          {DOC_OUTLINE.length === 0 ? (
            <EmptyPanel
              dense
              icon='format_list_bulleted'
              title='大纲窗格是空的'
              description='演示文稿没有可定位的章节。'
            />
          ) : (
            <ul className='space-y-1'>
              {DOC_OUTLINE.map((item) => (
                <li
                  key={item.id}
                  className='flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 font-body-sm'
                >
                  <span className='min-w-0 truncate'>{item.title}</span>
                  <span
                    className={cn(
                      'shrink-0 font-label-sm',
                      item.flag === '无变更'
                        ? 'text-foreground-muted-light'
                        : item.flag === '完全删除'
                          ? 'text-status-destructive'
                          : 'text-secondary'
                    )}
                  >
                    {item.flag}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className='mt-3 font-label-sm text-foreground-muted-light'>
            快捷跳转 J 下一个 / K 上一个
          </p>
        </aside>

        <div className='space-y-space-md'>
          {tab === 'history' ? (
            <section className='overflow-hidden rounded-lg bg-surface-container-lowest shadow-xs'>
              {DOC_HISTORY.length === 0 ? (
                <EmptyPanel
                  icon='history'
                  title='没有历史版本'
                  description='版本列表来自本地演示，当前没有可回看的记录。'
                />
              ) : (
                DOC_HISTORY.map((item) => (
                  <div
                    key={item.ver}
                    className='flex items-center justify-between border-b border-border-light px-space-md py-3 last:border-0'
                  >
                    <div>
                      <div className='font-body-md-medium'>{item.ver}</div>
                      <div className='font-body-sm text-foreground-muted-light'>
                        {item.note} · SHA {item.sha}
                      </div>
                    </div>
                    <Button
                      variant={picked === item.ver ? 'default' : 'outline'}
                      size='sm'
                      onClick={() => setPicked(item.ver)}
                    >
                      {picked === item.ver ? '当前查看' : '查看该版本'}
                    </Button>
                  </div>
                ))
              )}
            </section>
          ) : null}

          {tab === 'preview' ? <PreviewArticle /> : null}

          {tab === 'diff' ? (
            <>
              <section className='rounded-lg bg-surface-container-lowest p-space-md shadow-xs'>
                <div className='mb-3 flex flex-wrap items-center gap-2'>
                  <h2 className='font-headline-sm'>{PROSE_DIFF.heading}</h2>
                  <span className='rounded bg-secondary-fixed px-1.5 py-0.5 font-label-sm text-on-secondary-fixed'>
                    {PROSE_DIFF.badge}
                  </span>
                </div>
                <div
                  className={cn(
                    'grid gap-3',
                    layout === 'side' ? 'md:grid-cols-2' : 'grid-cols-1'
                  )}
                >
                  <article className='rounded-lg bg-status-destructive-bg-light/70 p-3'>
                    <div className='mb-2 font-label-sm text-foreground-muted-light'>
                      {base.label} · {base.sha}
                    </div>
                    <p className='font-body-sm leading-relaxed'>{PROSE_DIFF.baseBody}</p>
                    <p className='mt-2 font-label-sm text-status-destructive'>
                      {PROSE_DIFF.baseNote}
                    </p>
                  </article>
                  <article className='rounded-lg bg-status-success-bg-light p-3'>
                    <div className='mb-2 font-label-sm text-foreground-muted-light'>
                      {current.label} · {current.sha}
                    </div>
                    <p className='font-body-sm leading-relaxed'>{PROSE_DIFF.currentBody}</p>
                    <p className='mt-2 font-label-sm text-status-success'>
                      {PROSE_DIFF.currentNote}
                    </p>
                  </article>
                </div>
              </section>

              <section className='overflow-hidden rounded-lg bg-surface-container-lowest shadow-xs'>
                <div className='flex items-center justify-between border-b border-border-light px-space-md py-2 font-label-sm'>
                  <span>3. 微服务链路追踪客户端与通信组件迁移</span>
                  <span className='font-code-sm text-foreground-muted-light'>
                    {CODE_DIFF.file}
                  </span>
                </div>
                <div
                  className={cn(
                    'grid',
                    layout === 'side' ? 'md:grid-cols-2' : 'grid-cols-1'
                  )}
                >
                  <DiffColumn
                    title={`基准基线 · ${base.id}`}
                    sha={base.sha}
                    lines={leftLines}
                  />
                  <DiffColumn
                    title={`当前对照 · ${current.id}`}
                    sha={current.sha}
                    lines={rightLines}
                  />
                </div>
              </section>

              <section className='rounded-lg bg-surface-container-lowest p-space-md shadow-xs'>
                <div className='mb-3 flex items-center justify-between'>
                  <h2 className='font-headline-sm'>5. 微服务核心网络超时与重试配置矩阵</h2>
                  <span className='font-code-sm text-foreground-muted-light'>
                    application.yml 统一配置层
                  </span>
                </div>
                <div
                  className={cn(
                    'grid gap-3',
                    layout === 'side' ? 'md:grid-cols-2' : 'grid-cols-1'
                  )}
                >
                  <MatrixTable
                    title={`原参数设定 (${base.id})`}
                    rows={CONFIG_MATRIX.map((row) => ({
                      name: row.name,
                      value: row.base,
                      note: row.baseNote,
                    }))}
                  />
                  <MatrixTable
                    title={`当前升级设定 (${current.id})`}
                    rows={CONFIG_MATRIX.map((row) => ({
                      name: row.name,
                      value: row.current,
                      note: row.currentNote,
                    }))}
                    emphasis
                  />
                </div>
              </section>
            </>
          ) : null}
        </div>
      </div>

      <footer className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-light bg-surface-container-lowest px-4 py-3 font-label-sm text-foreground-muted-light'>
        <span className='inline-flex items-center gap-1.5 text-on-surface'>
          <MaterialIcon name='verified' size={16} className='text-status-success' />
          最后审核人：架构委员会 (Arch-Board) · 工单 #REQ-20261018-092 已归档
        </span>
        <span>DLP 密级水印防护已挂载：EMP-0012 (2026-10-18)</span>
        <span className='inline-flex items-center gap-1'>
          <DemoMark />
          展开详细提交日志仅展示本地样例
        </span>
      </footer>
    </div>
  )
}

function PreviewArticle() {
  return (
    <article className='max-w-3xl space-y-3 rounded-lg bg-surface-container-lowest p-space-md shadow-xs'>
      <h2 className='font-headline-sm'>2. 虚拟线程与核心并发模型落地 (JDK 21+)</h2>
      <div className='rounded-lg border border-secondary/15 bg-secondary-fixed/40 p-3 font-body-sm'>
        <strong>架构推荐</strong>
        ：自 Spring Boot 3.2 起，底层内嵌 Tomcat 与 TaskExecution 体系已原生适配 Project
        Loom 虚拟线程。非阻塞高 I/O 网关建议全量开启。
      </div>
      <p className='font-body-md text-on-surface-variant'>
        在工程配置模块 application.yml 中开启全局虚拟线程开关。下列代码块来自本地演示文稿。
      </p>
      <pre className='overflow-auto rounded-lg bg-inverse-surface p-3 font-code-sm text-status-success'>
        {`spring:
  threads:
    virtual:
      enabled: true`}
      </pre>
      <div className='rounded-lg border border-status-warning/20 bg-status-warning-bg-light p-3 font-body-sm'>
        <div className='font-body-md-medium'>废弃与性能禁用提示</div>
        <p className='mt-1 text-on-surface-variant'>
          严禁在声明 @Async 中执行长时间 synchronized 代码块，统一改用 ReentrantLock。
        </p>
      </div>
    </article>
  )
}

function VersionSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: { id: string; label: string }[]
  onChange: (id: string) => void
}) {
  return (
    <label className='flex items-center gap-2'>
      <span className='font-label-sm whitespace-nowrap text-foreground-muted-light uppercase'>
        {label}
      </span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          size='sm'
          className='h-8 rounded-lg border-0 bg-surface-subtle-light px-3 font-body-md text-on-surface shadow-none'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent position='popper'>
          <SelectGroup>
            {options.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </label>
  )
}

function DiffColumn({
  title,
  sha,
  lines,
}: {
  title: string
  sha: string
  lines: DiffLine[]
}) {
  return (
    <div className='border-border-light md:border-r md:last:border-r-0'>
      <div className='border-b border-border-light px-3 py-2 font-label-sm text-foreground-muted-light'>
        {title}
        <span className='ml-2 font-code-sm'>{sha}</span>
      </div>
      <pre className='overflow-auto p-3 font-code-sm leading-6'>
        {lines.map((line) => (
          <div
            key={`${title}-${line.n}-${line.text}`}
            className={cn(
              'px-1',
              line.mark === 'del' && 'bg-status-destructive-bg-light text-status-destructive',
              line.mark === 'add' && 'bg-status-success-bg-light text-status-success'
            )}
          >
            <span className='mr-3 inline-block w-6 text-foreground-muted-light'>{line.n}</span>
            {line.mark === 'del' ? '- ' : line.mark === 'add' ? '+ ' : '  '}
            {line.text}
          </div>
        ))}
      </pre>
    </div>
  )
}

function MatrixTable({
  title,
  rows,
  emphasis,
}: {
  title: string
  rows: { name: string; value: string; note: string }[]
  emphasis?: boolean
}) {
  return (
    <div className='overflow-hidden rounded-lg border border-border-light'>
      <div
        className={cn(
          'px-3 py-2 font-label-sm',
          emphasis
            ? 'bg-status-success-bg-light text-status-success'
            : 'bg-surface-subtle-light text-foreground-muted-light'
        )}
      >
        {title}
      </div>
      <table className='w-full text-left font-body-sm'>
        <thead className='font-label-sm text-foreground-muted-light'>
          <tr>
            <th className='px-3 py-1.5 font-medium'>参数键名</th>
            <th className='px-3 py-1.5 font-medium'>设定值</th>
            <th className='px-3 py-1.5 font-medium'>语义说明</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className='border-t border-border-light/70'>
              <td className='px-3 py-1.5 font-code-sm'>{row.name}</td>
              <td className='px-3 py-1.5'>{row.value}</td>
              <td className='px-3 py-1.5 text-foreground-muted-light'>{row.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
