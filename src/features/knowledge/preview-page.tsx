import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { SurfaceCard } from '@/components/business/surface-card'
import { DOC_OUTLINE } from '@/features/knowledge/demo-data'

type Tab = 'preview' | 'diff' | 'history'

const HISTORY = [
  { ver: 'v2.4.0', note: '最新发布 · 2026-10-18', sha: '8f92bdc' },
  { ver: 'v2.3.2', note: '2026-09-15 提交 · 架构评审', sha: '3a10df8' },
  { ver: 'v2.3.1', note: '2026-08-30 提交 · 缺陷修复', sha: '91c2aa0' },
  { ver: 'v2.2.0', note: '2026-06-12 提交 · 正式基线', sha: '44b11e2' },
]

export function KnowledgePreviewPage() {
  const { t } = useTranslation()
  const [tab, setTab] = useState<Tab>('diff')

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
            <Badge>L2 部门受控</Badge>
            <Badge tone='success'>已发布生效</Badge>
            <Badge>v2.4.0 (2026-10-18)</Badge>
            <DemoMark />
          </div>
          <p className='mt-1 font-label-sm text-foreground-muted-light'>
            维护人：张三 (架构组) ｜ 字数：14,820 字 ｜ 阅读热度：1,420 次 ｜
            {t('knowledge.noReviewResult')}
          </p>
        </div>
        <div className='flex flex-wrap gap-2'>
          <Button
            variant='outline'
            size='sm'
            disabled
            title={t('common.unsupported')}
          >
            <MaterialIcon name='download' size={16} /> 导出
          </Button>
          <Button variant='outline' size='sm'>
            <MaterialIcon name='share' size={16} /> 分享只读
          </Button>
          <Button variant='outline' size='sm'>
            <MaterialIcon name='history' size={16} /> 回滚至该版本
          </Button>
          <Link
            to='/knowledge/editor'
            className='inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 font-label-sm text-primary-foreground'
          >
            <MaterialIcon name='edit_square' size={16} />
            {t('knowledge.editDraft')}
          </Link>
        </div>
      </div>

      <div className='flex flex-wrap gap-1 rounded-xl bg-surface-container-lowest p-1 shadow-sm'>
        {(
          [
            ['preview', t('knowledge.tabPreview')],
            ['diff', t('knowledge.tabDiff')],
            ['history', t('knowledge.tabHistory')],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type='button'
            onClick={() => setTab(id)}
            className={cn(
              'rounded-lg px-3 py-1.5 font-body-sm',
              tab === id
                ? 'bg-secondary-fixed text-on-secondary-fixed'
                : 'text-on-surface-variant hover:bg-surface-container-low'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className='grid gap-space-md lg:grid-cols-[240px_minmax(0,1fr)]'>
        <SurfaceCard className='p-space-md'>
          <h2 className='mb-2 font-headline-sm'>文档大纲与差异点</h2>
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
                  <span>{item.title}</span>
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
        </SurfaceCard>

        <SurfaceCard className='p-space-md'>
          {tab === 'history' ? (
            HISTORY.length === 0 ? (
              <EmptyPanel
                icon='history'
                title='没有历史版本'
                description='版本列表来自本地演示，当前没有可回看的记录。'
              />
            ) : (
              <div className='-m-space-md'>
                {HISTORY.map((item) => (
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
                    <Button variant='outline' size='sm'>
                      查看该版本
                    </Button>
                  </div>
                ))}
              </div>
            )
          ) : null}

          {tab === 'preview' ? (
            <article className='max-w-3xl space-y-3'>
              <h2 className='font-headline-sm'>
                2. 虚拟线程与核心并发模型落地 (JDK 21+)
              </h2>
              <p className='font-body-md text-on-surface-variant'>
                自 Spring Boot 3.2 起，底层内嵌 Tomcat 与 TaskExecution
                体系已原生适配 Project Loom 虚拟线程。非阻塞高 I/O
                网关建议全量开启。
              </p>
              <pre className='overflow-auto rounded-lg bg-surface-subtle-light p-3 font-code-sm'>
                {`spring:
  threads:
    virtual:
      enabled: true`}
              </pre>
            </article>
          ) : null}

          {tab === 'diff' ? (
            <>
              <div className='mb-3 flex flex-wrap items-center justify-between gap-2 font-label-sm'>
                <span>+ 48 行新增 - 16 行删除 ~ 12 行修改</span>
                <span className='text-foreground-muted-light'>左右并排</span>
              </div>
              <div className='grid gap-3 md:grid-cols-2'>
                <div>
                  <div className='mb-2 font-label-sm text-foreground-muted-light'>
                    基准基线 · v2.3.2 (3a10df8)
                  </div>
                  <div className='rounded-lg bg-status-destructive-bg-light p-3 font-body-sm'>
                    Spring Boot 2.7.x 框架依赖操作系统内核线程池（Platform
                    Threads）。 默认
                    server.tomcat.threads.max=200，高吞吐场景容易产生线程上下文切换开销。
                  </div>
                </div>
                <div>
                  <div className='mb-2 font-label-sm text-foreground-muted-light'>
                    当前对照 · v2.4.0 (8f92bdc)
                  </div>
                  <div className='rounded-lg bg-status-success-bg-light p-3 font-body-sm'>
                    架构升级至 Spring Boot 3.2+ 与 JDK 21，全局启用虚拟线程
                    (Project Loom)， 解除连接数与系统原生线程绑定的硬件瓶颈。
                  </div>
                </div>
              </div>
              <pre className='mt-4 overflow-auto rounded-lg bg-surface-subtle-light p-3 font-code-sm'>
                {`45  @Configuration
46 - @EnableEurekaClient
46 + @AutoConfiguration
47 - public class OrderClientLegacyConfiguration {
47 + public class OrderClient3xConfiguration {`}
              </pre>
            </>
          ) : null}
        </SurfaceCard>
      </div>
    </div>
  )
}
