import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DemoMark } from '@/components/business/demo-mark'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { SurfaceCard } from '@/components/business/surface-card'
import { PROCESS_TASKS } from '@/features/process/demo-data'

export function ProcessArchivedPage() {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const archived = PROCESS_TASKS.filter(
    (task) => task.tab === 'done' || task.tab === 'start'
  )
  const visible = archived.filter((task) => {
    const keyword = query.trim()
    if (!keyword) return true
    return `${task.id} ${task.title} ${task.applicant} ${task.org}`.includes(
      keyword
    )
  })
  const [selectedId, setSelectedId] = useState<string | undefined>(
    archived[0]?.id
  )
  const selected = visible.find((task) => task.id === selectedId)

  return (
    <div className='space-y-space-lg'>
      <PageHeader
        title={t('process.archivedTitle')}
        badge={
          <>
            <Badge>{t('process.archivedBadge')}</Badge>
            <DemoMark />
          </>
        }
        description='查看已办结、我发起以及归档中的流程任务。下列条目来自画布演示数据，不是服务器归档。'
      />

      <SurfaceCard className='p-4'>
        <div className='flex flex-wrap items-end gap-3'>
          <div className='w-[320px] shrink-0'>
            <div className='mb-1 font-label-sm text-muted-foreground'>
              关键词
            </div>
            <div className='relative'>
              <MaterialIcon
                name='search'
                size={16}
                className='pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground-muted-light'
              />
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') setQuery(draft)
                }}
                placeholder='按流水号、标题或申请人筛选'
                className='h-9 w-full rounded-lg border border-border-light bg-surface-container-lowest pr-3 pl-8 font-body-sm'
              />
            </div>
          </div>
          <Button
            onClick={() => {
              setQuery(draft)
              setSelectedId(undefined)
            }}
          >
            <MaterialIcon name='filter_alt' size={16} />
            查询
          </Button>
          <Button
            variant='outline'
            onClick={() => {
              setDraft('')
              setQuery('')
            }}
          >
            {t('common.reset')}
          </Button>
        </div>
      </SurfaceCard>

      <div className='grid grid-cols-1 items-start gap-space-md lg:grid-cols-12'>
        <SurfaceCard className='overflow-hidden p-0 lg:col-span-4'>
          {visible.length === 0 ? (
            <EmptyPanel
              dense
              icon='inventory_2'
              title={t('process.archivedEmpty')}
              description='没有符合筛选的归档任务。清空搜索可恢复本地演示列表。'
            />
          ) : (
            <div className='space-y-1.5 p-space-sm'>
              {visible.map((task) => {
                const active = selected?.id === task.id
                return (
                  <button
                    key={task.id}
                    type='button'
                    onClick={() => setSelectedId(task.id)}
                    className={cn(
                      'group relative block w-full rounded-lg p-3.5 text-left transition-all',
                      active
                        ? 'bg-surface-container-high/60'
                        : 'bg-surface-container-lowest hover:bg-surface-subtle-light'
                    )}
                  >
                    <div className='flex items-center justify-between gap-2'>
                      <span className='font-code-sm text-foreground-muted-light'>
                        #{task.id}
                      </span>
                      <Badge tone='success'>
                        {task.tab === 'done' ? '已办结' : '处理中'}
                      </Badge>
                    </div>
                    <div className='mt-1.5 font-body-md-medium'>{task.title}</div>
                    <p className='mt-1 font-body-sm text-foreground-muted-light'>
                      {task.applicant} · {task.org}
                    </p>
                  </button>
                )
              })}
            </div>
          )}
        </SurfaceCard>
        <SurfaceCard className='p-space-md lg:col-span-8'>
          {selected ? (
            <div className='space-y-space-sm'>
              <h2 className='font-headline-sm'>{selected.title}</h2>
              <p className='font-code-sm text-foreground-muted-light'>
                {selected.id}
              </p>
              <dl className='grid gap-3 sm:grid-cols-2'>
                <div>
                  <dt className='font-label-sm text-foreground-muted-light'>
                    申请人
                  </dt>
                  <dd className='font-body-sm'>{selected.applicant}</dd>
                </div>
                <div>
                  <dt className='font-label-sm text-foreground-muted-light'>
                    业务单元
                  </dt>
                  <dd className='font-body-sm'>{selected.org}</dd>
                </div>
                <div>
                  <dt className='font-label-sm text-foreground-muted-light'>
                    办理结果
                  </dt>
                  <dd className='font-body-sm'>{selected.reviewer}</dd>
                </div>
                <div>
                  <dt className='font-label-sm text-foreground-muted-light'>
                    时间
                  </dt>
                  <dd className='font-body-sm'>{selected.submittedAt}</dd>
                </div>
              </dl>
              <p className='flex items-center gap-1 font-body-sm text-foreground-muted-light'>
                <MaterialIcon name='inventory_2' size={16} />
                归档详情仅在本地演示中展示。
              </p>
            </div>
          ) : (
            <EmptyPanel
              icon='inventory_2'
              title={t('process.archivedEmpty')}
              description='从左侧选择一条已办结或我发起的演示任务。'
            />
          )}
        </SurfaceCard>
      </div>
    </div>
  )
}
