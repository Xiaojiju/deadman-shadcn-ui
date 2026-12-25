import { describe, expect, it } from 'vitest'
import type { WorkflowDsl } from '@/api/process'
import { buildFlowPreviewItems } from '@/features/process/process-flow-preview-data'

const expenseDsl: WorkflowDsl = {
  meta: { title: '费用报销' },
  nodes: [
    { code: 'start', type: 'START', name: '开始' },
    {
      code: 'approve_1',
      type: 'APPROVE',
      name: '部门主管',
      assigneeType: 'MANAGER',
      assigneeRef: 'STARTER',
      slaHours: 24,
    },
    { code: 'gw_amount', type: 'GATEWAY', name: '金额互斥网关' },
    {
      code: 'approve_high',
      type: 'APPROVE',
      name: '高额审批',
      assigneeType: 'USER',
      assigneeRef: 'u-high',
      slaHours: 24,
    },
    {
      code: 'approve_low',
      type: 'APPROVE',
      name: '低额审批',
      assigneeType: 'USER',
      assigneeRef: 'u-low',
      slaHours: 24,
    },
    { code: 'end', type: 'END', name: '结束' },
  ],
  edges: [
    { from: 'start', to: 'approve_1' },
    { from: 'approve_1', to: 'gw_amount' },
    {
      from: 'gw_amount',
      to: 'approve_high',
      conditionExpr: "#form['amount'] > 1000",
      defaultEdge: false,
    },
    { from: 'gw_amount', to: 'approve_low', defaultEdge: true },
    { from: 'approve_high', to: 'end' },
    { from: 'approve_low', to: 'end' },
  ],
}

function labels(amount: number) {
  return buildFlowPreviewItems(expenseDsl, {
    formValues: { amount },
  }).map((item) =>
    item.kind === 'condition'
      ? `cond:${item.branchName}:${item.matched ? 'hit' : 'miss'}`
      : `${item.code}${item.inactive ? ':off' : ''}`
  )
}

describe('buildFlowPreviewItems', () => {
  it('places exclusive branch nodes under their gateway conditions', () => {
    expect(labels(100)).toEqual([
      'start',
      'approve_1',
      'gw_amount',
      'cond:高额审批:miss',
      'approve_high:off',
      'cond:低额审批:hit',
      'approve_low',
      'end',
    ])
  })

  it('keeps the unmatched low branch after its condition when amount is high', () => {
    expect(labels(2000)).toEqual([
      'start',
      'approve_1',
      'gw_amount',
      'cond:高额审批:hit',
      'approve_high',
      'cond:低额审批:miss',
      'approve_low:off',
      'end',
    ])
  })

  it('marks only gateway children as branch items', () => {
    const items = buildFlowPreviewItems(expenseDsl, {
      formValues: { amount: 100 },
    })
    expect(
      items.map((item) =>
        item.kind === 'condition'
          ? `${item.branchName}:${item.branch ? item.branchIndex : 'main'}`
          : `${item.code}:${item.branch ? item.branchIndex : 'main'}`
      )
    ).toEqual([
      'start:main',
      'approve_1:main',
      'gw_amount:main',
      '高额审批:0',
      'approve_high:0',
      '低额审批:1',
      'approve_low:1',
      'end:main',
    ])
  })
})
