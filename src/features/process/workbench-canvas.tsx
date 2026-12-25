import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { useDroppable } from '@dnd-kit/core'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/business/material-icon'

/** 画布渲染用的阶段快照，字段与编排工作台 Stage 对齐。 */
type WorkbenchCanvasStage = {
  id: string
  title: string
  nodeCode: string
  nodeName: string
  body: string
  kind:
    'approve' | 'gateway' | 'parallel' | 'inclusive' | 'service' | 'cc' | 'auto'
  slaHours?: number
  approveMode?: 'SINGLE' | 'ALL' | 'ANY'
  webhookUrl?: string
  branches?: {
    nodeCode: string
    nodeName: string
    conditionExpr?: string
    defaultEdge?: boolean
  }[]
}

type NodeKind = 'start' | 'stage' | 'branch' | 'end'

type LaidNode = {
  id: string
  kind: NodeKind
  stageIndex: number
  branchIndex?: number
  x: number
  y: number
  w: number
  h: number
}

type LaidEdge = {
  id: string
  from: string
  to: string
  tone: 'active' | 'rule' | 'muted'
  dashed?: boolean
  label?: string
  labelTone?: 'danger' | 'muted'
  /** 多路汇入时的目标端口序号，避免箭头叠在同一点。 */
  toPort?: number
  /** 目标节点的汇入端口总数。 */
  toPortCount?: number
}

type Layout = {
  nodes: LaidNode[]
  edges: LaidEdge[]
  width: number
  height: number
}

const START_W = 220
const START_H = 60
const APPROVE_W = 260
const APPROVE_H = 86
const GATEWAY_W = 220
const GATEWAY_H = 60
const BRANCH_W = 235
const BRANCH_H = 78
const SERVICE_W = 260
const SERVICE_H = 78
const CC_W = 240
const CC_H = 60
const GAP_Y = 48
const BRANCH_GAP = 16
const BRANCH_TOP_GAP = 64
/** 连线从底部锚点外侧起笔，避免箭头被节点卡片挡住。 */
const EDGE_FROM_OFFSET = 10
/** 连线在顶部锚点外侧收笔，给箭头头部留出完整可见空间。 */
const EDGE_TO_OFFSET = 14

function isBranching(kind: WorkbenchCanvasStage['kind']) {
  return kind === 'gateway' || kind === 'parallel' || kind === 'inclusive'
}

function stageSize(kind: WorkbenchCanvasStage['kind']) {
  if (kind === 'gateway' || kind === 'inclusive' || kind === 'parallel') {
    return { w: GATEWAY_W, h: GATEWAY_H }
  }
  if (kind === 'service') return { w: SERVICE_W, h: SERVICE_H }
  if (kind === 'cc') return { w: CC_W, h: CC_H }
  return { w: APPROVE_W, h: APPROVE_H }
}

function bezier(x1: number, y1: number, x2: number, y2: number) {
  if (Math.abs(x1 - x2) < 6) {
    const mid = (y1 + y2) / 2
    return `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`
  }
  const dy = Math.max(28, (y2 - y1) * 0.55)
  return `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`
}

/**
 * 按 DAG 拓扑把开始节点、阶段和网关分支排成纵向画布。
 * 画布宽度跟随中间栏，不使用设计稿的固定版心。
 */
function layoutCanvas(
  stages: WorkbenchCanvasStage[],
  canvasWidth: number,
  selected: number
): Layout {
  const width = Math.max(canvasWidth, 560)
  const cx = width / 2
  const nodes: LaidNode[] = []
  const edges: LaidEdge[] = []
  let y = 24

  const start: LaidNode = {
    id: 'start',
    kind: 'start',
    stageIndex: -1,
    x: cx - START_W / 2,
    y,
    w: START_W,
    h: START_H,
  }
  nodes.push(start)
  y += START_H + GAP_Y

  let prevIds = ['start']
  const highlightUntil = selected

  stages.forEach((stage, index) => {
    const size = stageSize(stage.kind)
    const stageNode: LaidNode = {
      id: stage.id,
      kind: 'stage',
      stageIndex: index,
      x: cx - size.w / 2,
      y,
      w: size.w,
      h: size.h,
    }
    nodes.push(stageNode)
    const activePath = index <= highlightUntil
    prevIds.forEach((from, fromIndex) => {
      edges.push({
        id: `${from}->${stage.id}-${fromIndex}`,
        from,
        to: stage.id,
        tone: activePath ? 'active' : 'muted',
        toPort: fromIndex,
        toPortCount: prevIds.length,
      })
    })
    y += size.h

    if (isBranching(stage.kind) && (stage.branches?.length ?? 0) > 0) {
      const branches = stage.branches ?? []
      y += BRANCH_TOP_GAP
      const totalW =
        branches.length * BRANCH_W + (branches.length - 1) * BRANCH_GAP
      const startX = Math.max(12, cx - totalW / 2)
      const branchIds: string[] = []
      branches.forEach((branch, branchIndex) => {
        const id = `${stage.id}:b${branchIndex}`
        const node: LaidNode = {
          id,
          kind: 'branch',
          stageIndex: index,
          branchIndex,
          x: startX + branchIndex * (BRANCH_W + BRANCH_GAP),
          y,
          w: BRANCH_W,
          h: BRANCH_H,
        }
        nodes.push(node)
        branchIds.push(id)
        const isRule = !branch.defaultEdge && stage.kind !== 'parallel'
        edges.push({
          id: `${stage.id}->${id}`,
          from: stage.id,
          to: id,
          tone: index < highlightUntil ? 'active' : isRule ? 'rule' : 'muted',
          dashed: isRule,
          label: branch.nodeName,
          labelTone: isRule ? 'danger' : 'muted',
        })
      })
      y += BRANCH_H + GAP_Y
      prevIds = branchIds
    } else {
      y += GAP_Y
      prevIds = [stage.id]
    }
  })

  if (stages.length === 0) {
    y += 24
  }

  return {
    nodes,
    edges,
    width,
    height: Math.max(y + 72, 520),
  }
}

function nodeTop(node: LaidNode) {
  return { x: node.x + node.w / 2, y: node.y }
}

function nodeBottom(node: LaidNode) {
  return { x: node.x + node.w / 2, y: node.y + node.h }
}

/** 连线起点：落在源节点底部锚点下方。 */
function edgeStart(node: LaidNode) {
  const point = nodeBottom(node)
  return { x: point.x, y: point.y + EDGE_FROM_OFFSET }
}

/** 连线终点：停在目标节点顶部锚点上方，避免箭头被卡片遮挡。 */
function edgeEnd(node: LaidNode, edge?: LaidEdge) {
  const point = nodeTop(node)
  const count = edge?.toPortCount ?? 1
  const port = edge?.toPort ?? 0
  if (count <= 1) {
    return { x: point.x, y: point.y - EDGE_TO_OFFSET }
  }
  const spread = Math.min(56, node.w * 0.28)
  return {
    x: point.x + (port - (count - 1) / 2) * spread,
    y: point.y - EDGE_TO_OFFSET,
  }
}

function CanvasDropSurface({
  children,
  dragging,
}: {
  children: ReactNode
  dragging: boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id: 'process-canvas' })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'relative h-[760px] w-full overflow-auto rounded-xl border border-border-light select-none',
        isOver && 'ring-2 ring-secondary/30',
        dragging && 'bg-secondary-fixed/10'
      )}
    >
      {children}
    </div>
  )
}

function Anchor({
  className,
  tone = 'blue',
}: {
  className?: string
  tone?: 'blue' | 'amber' | 'muted'
}) {
  return (
    <span
      className={cn(
        'absolute h-2.5 w-2.5 rounded-full border-2 border-surface-container-lowest shadow-xs',
        tone === 'blue' && 'bg-secondary',
        tone === 'amber' && 'bg-status-warning',
        tone === 'muted' && 'bg-outline-variant',
        className
      )}
    />
  )
}

/**
 * 主流程 DAG 画布：点阵底、贝塞尔连线、节点选中高亮与画布工具栏。
 */
export function WorkbenchCanvas({
  title,
  stages,
  selected,
  dragging,
  onSelect,
  onAddNode,
}: {
  title: string
  stages: WorkbenchCanvasStage[]
  selected: number
  dragging: boolean
  onSelect: (index: number) => void
  /** 画布底部「新增节点」入口，默认追加人工审批卡片。 */
  onAddNode?: () => void
}) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [zoom, setZoom] = useState(100)
  const [gridOn, setGridOn] = useState(true)

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const update = () => setWidth(el.clientWidth)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const layout = useMemo(
    () => layoutCanvas(stages, width, selected),
    [stages, width, selected]
  )
  const nodeMap = useMemo(
    () => new Map(layout.nodes.map((node) => [node.id, node])),
    [layout.nodes]
  )
  const incomingCount = useMemo(() => {
    const counts = new Map<string, number>()
    layout.edges.forEach((edge) => {
      counts.set(edge.to, (counts.get(edge.to) ?? 0) + 1)
    })
    return counts
  }, [layout.edges])

  const nodeCount = layout.nodes.filter((node) => node.kind !== 'end').length
  const edgeCount = layout.edges.length
  const scale = zoom / 100

  const gridStyle: CSSProperties = gridOn
    ? {
        backgroundColor: 'var(--surface-muted-light)',
        backgroundImage: 'radial-gradient(#cbd5e1 1.2px, transparent 1.2px)',
        backgroundSize: `${16 * scale}px ${16 * scale}px`,
      }
    : { backgroundColor: 'var(--surface-muted-light)' }

  return (
    <div className='flex flex-col gap-space-sm'>
      <div className='flex flex-wrap items-center justify-between gap-2 pb-1'>
        <div className='flex items-center gap-2'>
          <span className='font-headline-sm font-bold text-foreground-light'>
            主流程画布
          </span>
          <span className='rounded-full bg-secondary-fixed/50 px-2.5 py-0.5 font-label-sm font-medium text-secondary'>
            自由连线模式 · {nodeCount} 个节点 · {edgeCount} 条连线
          </span>
        </div>
        <div className='flex items-center gap-1 rounded-lg border border-border-light/70 bg-surface-subtle-light p-1'>
          <button
            type='button'
            title='缩小画布'
            className='flex h-6 w-6 items-center justify-center rounded text-foreground-muted-light hover:bg-surface-container-lowest hover:text-on-surface'
            onClick={() => setZoom((value) => Math.max(50, value - 10))}
          >
            <MaterialIcon name='remove' size={15} />
          </button>
          <span className='px-1.5 font-code-sm text-[11px] text-on-surface select-none'>
            {zoom}%
          </span>
          <button
            type='button'
            title='放大画布'
            className='flex h-6 w-6 items-center justify-center rounded text-foreground-muted-light hover:bg-surface-container-lowest hover:text-on-surface'
            onClick={() => setZoom((value) => Math.min(150, value + 10))}
          >
            <MaterialIcon name='add' size={15} />
          </button>
          <div className='mx-0.5 h-3.5 w-px bg-border-light' />
          <button
            type='button'
            title='自适应居中'
            className='flex h-6 w-6 items-center justify-center rounded text-foreground-muted-light hover:bg-surface-container-lowest hover:text-secondary'
            onClick={() => {
              setZoom(100)
              viewportRef.current?.scrollTo({ top: 0, left: 0 })
            }}
          >
            <MaterialIcon name='fit_screen' size={15} />
          </button>
          <button
            type='button'
            title='对齐网格'
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded hover:bg-surface-container-lowest',
              gridOn
                ? 'bg-surface-container-lowest text-secondary shadow-xs'
                : 'text-foreground-muted-light hover:text-on-surface'
            )}
            onClick={() => setGridOn((value) => !value)}
          >
            <MaterialIcon name='grid_on' size={15} />
          </button>
          <button
            type='button'
            title='重置视图'
            className='flex h-6 w-6 items-center justify-center rounded text-foreground-muted-light hover:bg-surface-container-lowest hover:text-on-surface'
            onClick={() => {
              setZoom(100)
              setGridOn(true)
              viewportRef.current?.scrollTo({ top: 0, left: 0 })
            }}
          >
            <MaterialIcon name='restart_alt' size={15} />
          </button>
        </div>
      </div>

      <div ref={viewportRef}>
        <CanvasDropSurface dragging={dragging}>
          <div
            className='relative min-h-full'
            style={{
              ...gridStyle,
              width: layout.width * scale,
              height: layout.height * scale,
            }}
          >
            <div
              className='absolute top-0 left-0 origin-top-left'
              style={{
                width: layout.width,
                height: layout.height,
                transform: `scale(${scale})`,
              }}
            >
              <svg
                className='pointer-events-none absolute inset-0 h-full w-full overflow-visible'
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                preserveAspectRatio='xMidYMin meet'
              >
                <defs>
                  <marker
                    id='wb-arrow-blue'
                    markerWidth='7'
                    markerHeight='7'
                    refX='6'
                    refY='3.5'
                    orient='auto'
                    markerUnits='strokeWidth'
                  >
                    <polygon points='0 0, 7 3.5, 0 7' fill='#0051d5' />
                  </marker>
                  <marker
                    id='wb-arrow-gray'
                    markerWidth='7'
                    markerHeight='7'
                    refX='6'
                    refY='3.5'
                    orient='auto'
                    markerUnits='strokeWidth'
                  >
                    <polygon points='0 0, 7 3.5, 0 7' fill='#94a3b8' />
                  </marker>
                  <marker
                    id='wb-arrow-amber'
                    markerWidth='7'
                    markerHeight='7'
                    refX='6'
                    refY='3.5'
                    orient='auto'
                    markerUnits='strokeWidth'
                  >
                    <polygon points='0 0, 7 3.5, 0 7' fill='#f59e0b' />
                  </marker>
                </defs>
                {layout.edges.map((edge) => {
                  const from = nodeMap.get(edge.from)
                  const to = nodeMap.get(edge.to)
                  if (!from || !to) return null
                  const start = edgeStart(from)
                  const end = edgeEnd(to, edge)
                  const stroke =
                    edge.tone === 'active'
                      ? '#0051d5'
                      : edge.tone === 'rule'
                        ? '#f59e0b'
                        : '#94a3b8'
                  const marker =
                    edge.tone === 'active'
                      ? 'url(#wb-arrow-blue)'
                      : edge.tone === 'rule'
                        ? 'url(#wb-arrow-amber)'
                        : 'url(#wb-arrow-gray)'
                  return (
                    <path
                      key={edge.id}
                      d={bezier(start.x, start.y, end.x, end.y)}
                      fill='none'
                      stroke={stroke}
                      strokeWidth={edge.tone === 'active' ? 2 : 1.8}
                      strokeDasharray={edge.dashed ? '4 3' : undefined}
                      markerEnd={marker}
                    />
                  )
                })}
              </svg>

              {layout.edges.map((edge) => {
                if (!edge.label) return null
                const from = nodeMap.get(edge.from)
                const to = nodeMap.get(edge.to)
                if (!from || !to) return null
                const start = edgeStart(from)
                const end = edgeEnd(to, edge)
                const x = (start.x + end.x) / 2
                const y = (start.y + end.y) / 2 - 10
                return (
                  <div
                    key={`${edge.id}-label`}
                    className={cn(
                      'absolute z-10 max-w-40 -translate-x-1/2 truncate rounded-full border px-2 py-0.5 font-label-sm text-[10px] font-medium shadow-xs',
                      edge.labelTone === 'danger'
                        ? 'border-status-destructive/20 bg-status-destructive-bg-light text-status-destructive'
                        : 'border-border-light bg-surface-container-lowest text-on-surface-variant'
                    )}
                    style={{ left: x, top: y }}
                    title={edge.label}
                  >
                    {edge.label}
                  </div>
                )
              })}

              {layout.nodes.map((node) => {
                if (node.kind === 'start') {
                  return (
                    <div
                      key={node.id}
                      className='absolute z-20 flex items-center gap-2.5 rounded-xl border border-border-light bg-surface-container-lowest p-2.5 shadow-sm'
                      style={{
                        left: node.x,
                        top: node.y,
                        width: node.w,
                        height: node.h,
                      }}
                    >
                      <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-status-success-bg-light font-headline-sm text-[14px] font-bold text-status-success'>
                        起
                      </span>
                      <span className='min-w-0'>
                        <span className='block truncate font-body-md-medium text-[13px] text-on-surface'>
                          发起申请（{title || '未命名流程'}）
                        </span>
                        <span className='block truncate font-label-sm text-[11px] text-foreground-muted-light'>
                          触发起点 · 表单提交
                        </span>
                      </span>
                      <Anchor
                        tone='blue'
                        className='-bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2'
                      />
                    </div>
                  )
                }

                const stage = stages[node.stageIndex]
                if (!stage) return null
                const active = selected === node.stageIndex

                if (node.kind === 'branch') {
                  const branch = stage.branches?.[node.branchIndex ?? 0]
                  if (!branch) return null
                  return (
                    <button
                      key={node.id}
                      type='button'
                      onClick={() => onSelect(node.stageIndex)}
                      className={cn(
                        'absolute z-20 flex flex-col gap-1.5 rounded-xl border bg-surface-container-lowest p-3 text-left shadow-sm transition-all',
                        active
                          ? 'border-secondary/30 ring-2 ring-secondary'
                          : 'border-border-light hover:border-secondary/60'
                      )}
                      style={{
                        left: node.x,
                        top: node.y,
                        width: node.w,
                        height: node.h,
                      }}
                    >
                      <Anchor
                        tone={
                          !branch.defaultEdge && stage.kind !== 'parallel'
                            ? 'amber'
                            : 'muted'
                        }
                        className='-top-1.5 left-1/2 -translate-x-1/2'
                      />
                      <span className='flex items-center gap-2'>
                        <span
                          className={cn(
                            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                            branch.defaultEdge
                              ? 'bg-surface-container-high text-on-surface'
                              : 'bg-secondary-fixed text-secondary'
                          )}
                        >
                          <MaterialIcon
                            name={
                              branch.defaultEdge ? 'groups' : 'verified_user'
                            }
                            size={16}
                          />
                        </span>
                        <span
                          className={cn(
                            'truncate font-body-md-medium text-[13px] font-semibold',
                            branch.nodeName
                              ? 'text-on-surface'
                              : 'text-foreground-muted-light'
                          )}
                        >
                          {branch.nodeName ||
                            (stage.kind === 'parallel'
                              ? '未命名分支'
                              : branch.defaultEdge
                                ? '默认分支'
                                : '条件分支')}
                        </span>
                      </span>
                      <span className='flex items-center justify-between text-[11px]'>
                        <span className='rounded bg-surface-subtle-light px-1.5 py-0.5 font-code-sm text-foreground-muted-light'>
                          {branch.nodeCode}
                        </span>
                        <span
                          className={cn(
                            'font-label-sm',
                            !branch.defaultEdge && stage.kind !== 'parallel'
                              ? 'text-status-destructive'
                              : 'text-foreground-muted-light'
                          )}
                        >
                          {branch.defaultEdge
                            ? '默认边'
                            : stage.kind === 'parallel'
                              ? '并行'
                              : '条件命中'}
                        </span>
                      </span>
                      <Anchor
                        tone='muted'
                        className='-bottom-1.5 left-1/2 -translate-x-1/2'
                      />
                    </button>
                  )
                }

                const branching = isBranching(stage.kind)
                return (
                  <button
                    key={node.id}
                    type='button'
                    onClick={() => onSelect(node.stageIndex)}
                    className={cn(
                      'absolute z-20 rounded-xl bg-surface-container-lowest text-left shadow-sm transition-all',
                      stage.kind === 'approve' || stage.kind === 'service'
                        ? 'flex flex-col gap-1.5 p-3'
                        : 'flex items-center gap-2.5 p-2.5',
                      active
                        ? 'border border-secondary/30 shadow-md ring-2 ring-secondary'
                        : stage.kind === 'gateway' || stage.kind === 'inclusive'
                          ? 'border border-status-warning/50 hover:border-status-warning'
                          : 'border border-border-light hover:border-secondary/60'
                    )}
                    style={{
                      left: node.x,
                      top: node.y,
                      width: node.w,
                      height: node.h,
                    }}
                  >
                    {(incomingCount.get(node.id) ?? 1) > 1 ? (
                      <>
                        <Anchor
                          tone='muted'
                          className='-top-1.5 left-[38%] -translate-x-1/2'
                        />
                        <Anchor
                          tone='muted'
                          className='-top-1.5 left-[62%] -translate-x-1/2'
                        />
                      </>
                    ) : (
                      <Anchor
                        tone='blue'
                        className='-top-1.5 left-1/2 h-3 w-3 -translate-x-1/2'
                      />
                    )}
                    {stage.kind === 'approve' ? (
                      <>
                        <span className='flex items-center justify-between gap-2'>
                          <span className='flex min-w-0 items-center gap-2'>
                            <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary font-headline-sm text-[13px] font-bold text-on-secondary'>
                              审
                            </span>
                            <span
                              className={cn(
                                'truncate font-body-md-medium text-[13px] font-semibold',
                                stage.nodeName
                                  ? 'text-on-surface'
                                  : 'text-foreground-muted-light'
                              )}
                            >
                              {stage.nodeName || '未命名审批'}
                            </span>
                          </span>
                          {active ? (
                            <span className='shrink-0 rounded bg-secondary px-1.5 py-0.5 font-label-sm text-[10px] text-on-secondary'>
                              已选中
                            </span>
                          ) : null}
                        </span>
                        <span className='flex items-center justify-between pt-0.5 text-[11px]'>
                          <span className='rounded bg-surface-container-high px-1.5 py-0.5 font-code-sm font-medium text-secondary'>
                            {stage.nodeCode}
                          </span>
                          <span className='rounded bg-status-success-bg-light px-1.5 py-0.5 font-label-sm font-medium text-status-success'>
                            SLA: {stage.slaHours ?? 24}小时
                          </span>
                        </span>
                      </>
                    ) : stage.kind === 'service' ? (
                      <>
                        <span className='flex items-center gap-2'>
                          <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-container text-surface'>
                            <MaterialIcon name='terminal' size={16} />
                          </span>
                          <span className='truncate font-body-md-medium text-[13px] font-semibold text-on-surface'>
                            {stage.nodeName || stage.title}
                          </span>
                        </span>
                        <span className='flex items-center justify-between text-[11px]'>
                          <span className='truncate font-code-sm text-foreground-muted-light'>
                            {stage.webhookUrl || 'POST /api/v1/permission'}
                          </span>
                          <span className='shrink-0 rounded bg-status-info-bg-light px-1.5 py-0.5 font-label-sm text-status-info'>
                            Webhook
                          </span>
                        </span>
                      </>
                    ) : branching ? (
                      <span className='flex items-center gap-2.5'>
                        <span
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-headline-sm text-[14px] font-bold',
                            stage.kind === 'parallel'
                              ? 'bg-surface-container-high text-on-surface'
                              : 'bg-status-warning-bg-light text-status-warning'
                          )}
                        >
                          {stage.kind === 'parallel' ? '并' : '关'}
                        </span>
                        <span className='min-w-0'>
                          <span
                            className={cn(
                              'block truncate font-body-md-medium text-[13px]',
                              stage.nodeName
                                ? 'text-on-surface'
                                : 'text-foreground-muted-light'
                            )}
                          >
                            {stage.nodeName ||
                              (stage.kind === 'parallel'
                                ? '未命名并行组'
                                : stage.kind === 'inclusive'
                                  ? '未命名包含网关'
                                  : '未命名条件网关')}
                          </span>
                          <span className='block truncate font-label-sm text-[11px] text-foreground-muted-light'>
                            {stage.kind === 'parallel'
                              ? '并行任务组 · 同时派发'
                              : stage.kind === 'inclusive'
                                ? '包含网关 · 多路汇合'
                                : '排他网关 · 自动分流'}
                          </span>
                        </span>
                      </span>
                    ) : (
                      <>
                        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-status-info-bg-light text-status-info'>
                          <MaterialIcon name='forward_to_inbox' size={18} />
                        </span>
                        <span className='min-w-0'>
                          <span className='block truncate font-body-md-medium text-[13px] text-on-surface'>
                            {stage.nodeName || stage.title}
                          </span>
                          <span className='block truncate font-label-sm text-[11px] text-foreground-muted-light'>
                            异步抄送 · 流程归档
                          </span>
                        </span>
                      </>
                    )}
                    {branching ? (
                      <>
                        <Anchor
                          tone='amber'
                          className='-bottom-1.5 left-[60px] -translate-x-1/2'
                        />
                        <Anchor
                          tone='muted'
                          className='right-[60px] -bottom-1.5 translate-x-1/2'
                        />
                      </>
                    ) : (
                      <Anchor
                        tone={active ? 'blue' : 'muted'}
                        className='-bottom-1.5 left-1/2 -translate-x-1/2'
                      />
                    )}
                  </button>
                )
              })}

              {stages.length === 0 ? (
                <div className='absolute top-[120px] left-1/2 z-10 w-70 -translate-x-1/2 rounded-xl border border-dashed border-border-light bg-surface-container-lowest/90 px-4 py-3 text-center shadow-xs'>
                  <p className='font-body-sm text-on-surface'>
                    画布上还没有阶段
                  </p>
                  <p className='mt-1 font-label-sm text-foreground-muted-light'>
                    从左侧节点库拖拽节点到此处，或点击节点库卡片追加。
                  </p>
                </div>
              ) : null}

              {onAddNode ? (
                <button
                  type='button'
                  className='absolute bottom-3 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border border-border-light bg-surface-container-lowest/95 px-3 py-1.5 font-label-sm text-secondary shadow-xs hover:bg-secondary-fixed/40'
                  onClick={onAddNode}
                >
                  <MaterialIcon name='add' size={14} />
                  新增节点自由排版
                </button>
              ) : null}

              <div className='absolute right-3 bottom-3 z-10 flex items-center gap-1.5 rounded-lg border border-border-light bg-surface-container-lowest/90 px-2.5 py-1 font-label-sm text-[11px] text-foreground-muted-light shadow-xs backdrop-blur-sm'>
                <MaterialIcon
                  name='drag_pan'
                  size={14}
                  className='text-secondary'
                />
                <span>拖拽节点自由排版 · 从锚点拖出连线</span>
              </div>
            </div>
          </div>
        </CanvasDropSurface>
      </div>
    </div>
  )
}
