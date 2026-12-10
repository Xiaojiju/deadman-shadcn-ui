import { describe, expect, it } from 'vitest'
import {
  buildConditionExpr,
  buildCompoundConditionExpr,
  parseConditionExpr,
  parseCompoundConditionExpr,
} from '@/features/process/condition-expression'

const ROUND_TRIP = [
  "#form['amount'] > 1000",
  "#form['amount'] >= 1000",
  "#form['amount'] < 1",
  "#form['amount'] <= 1",
  "#form['amount'] != 0",
  "#form['amount'] == 1000",
  "#form['name'] == 'x'",
  "#form['needLegal'] == true",
  "#form['needLegal'] != false",
  "#form['title'].contains('加急')",
  "#form['note'] == 'it''s'",
]

describe('condition builder spel', () => {
  it('往返解析比较、布尔、字符串和 contains', () => {
    for (const sample of ROUND_TRIP) {
      const parsed = parseConditionExpr(sample)
      expect(parsed, sample).not.toBeNull()
      expect(buildConditionExpr(parsed!)).toBe(sample)
    }
  })

  it('把中缀 contains 收成方法调用', () => {
    expect(parseConditionExpr("#form['title'] contains '加急'")).toMatchObject({
      key: 'title',
      operator: 'contains',
      value: '加急',
      literal: 'string',
    })
    expect(
      buildConditionExpr({
        key: 'title',
        operator: 'contains',
        value: '加急',
      })
    ).toBe("#form['title'].contains('加急')")
  })

  it('按字段类型输出数字或字符串', () => {
    expect(
      buildConditionExpr({
        key: 'amount',
        operator: '>',
        value: '1000',
        fieldType: 'amount',
      })
    ).toBe("#form['amount'] > 1000")
    expect(
      buildConditionExpr({
        key: 'title',
        operator: '==',
        value: '1000',
        fieldType: 'text',
      })
    ).toBe("#form['title'] == '1000'")
  })

  it('无法识别的表达式返回空', () => {
    expect(parseConditionExpr('')).toBeNull()
    expect(parseConditionExpr('amount > 1')).toBeNull()
    expect(parseConditionExpr("#form['a'] == 1 && true")).toBeNull()
    expect(
      buildConditionExpr({ key: '1bad', operator: '==', value: 'x' })
    ).toBe(null)
  })

  it('往返解析多条件 AND / OR', () => {
    const andExpr = "#form['amount'] > 1000 && #form['needLegal'] == true"
    const orExpr =
      "#form['dept'] == '法务' || #form['title'].contains('加急')"
    const mixed =
      "#form['amount'] >= 500 && #form['name'] == 'x' || #form['flag'] == false"

    for (const sample of [andExpr, orExpr, mixed]) {
      const compound = parseCompoundConditionExpr(sample)
      expect(compound, sample).not.toBeNull()
      expect(buildCompoundConditionExpr(compound!)).toBe(sample)
    }

    expect(parseCompoundConditionExpr(andExpr)).toMatchObject({
      joiners: ['&&'],
      clauses: [
        { key: 'amount', operator: '>', value: '1000', literal: 'number' },
        {
          key: 'needLegal',
          operator: '==',
          value: 'true',
          literal: 'boolean',
        },
      ],
    })
  })

  it('单条表达式也走复合解析', () => {
    const sample = "#form['amount'] > 1000"
    expect(parseCompoundConditionExpr(sample)).toEqual({
      clauses: [
        {
          key: 'amount',
          operator: '>',
          value: '1000',
          literal: 'number',
        },
      ],
      joiners: [],
    })
  })

  it('引号内的 && 不切分', () => {
    const sample = "#form['note'] == 'a && b'"
    expect(parseCompoundConditionExpr(sample)).toEqual({
      clauses: [
        {
          key: 'note',
          operator: '==',
          value: 'a && b',
          literal: 'string',
        },
      ],
      joiners: [],
    })
  })

  it('复合表达式任一支不完整则不输出', () => {
    expect(
      buildCompoundConditionExpr({
        clauses: [
          {
            key: 'amount',
            operator: '>',
            value: '1000',
            literal: 'number',
          },
          { key: '', operator: '==', value: '', literal: 'string' },
        ],
        joiners: ['&&'],
      })
    ).toBeNull()
  })
})
