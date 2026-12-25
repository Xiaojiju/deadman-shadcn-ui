import { describe, expect, it } from 'vitest'
import { parseFormEntries } from '@/features/process/form-value-entries'
import type { ProcessFormSchema } from '@/features/process/form-schema'

const schema: ProcessFormSchema = {
  title: '报销申请',
  fields: [
    { key: 'dept', label: '所属部门', type: 'system_dept' },
    { key: 'reimburser', label: '报销人', type: 'user' },
    { key: 'attachment', label: '附件', type: 'file' },
    { key: 'amount', label: '金额', type: 'amount' },
  ],
}

describe('parseFormEntries', () => {
  it('resolves department/user ids and localizes urgency meta', () => {
    const entries = parseFormEntries(
      JSON.stringify({
        dept: 'd1',
        reimburser: 'u1,u2',
        attachment: 'invoice.pdf',
        amount: '1280.5',
        __urgency: 'URGENT',
        __starterDepartmentId: 'd1',
      }),
      schema,
      {
        departments: [
          {
            id: 'd1',
            code: 'FIN',
            name: '财务部',
            parent: '',
            sortOrder: 1,
            enabled: true,
            members: 1,
          },
        ],
        users: [
          {
            id: 'u1',
            code: 'A1',
            name: '张三',
            username: 'zhangsan',
            phone: '',
            department: '财务部',
            departmentIds: ['d1'],
            role: '',
            roleCodes: [],
            roleNames: [],
            positionBindings: [],
            protected: false,
            enabled: true,
            createdAt: '',
          },
          {
            id: 'u2',
            code: 'A2',
            name: '李四',
            username: 'lisi',
            phone: '',
            department: '财务部',
            departmentIds: ['d1'],
            role: '',
            roleCodes: [],
            roleNames: [],
            positionBindings: [],
            protected: false,
            enabled: true,
            createdAt: '',
          },
        ],
      }
    )

    const byKey = Object.fromEntries(entries.map((item) => [item.key, item]))
    expect(byKey.dept?.value).toBe('财务部')
    expect(byKey.reimburser?.value).toBe('张三、李四')
    expect(byKey.attachment?.value).toBe('invoice.pdf')
    expect(byKey.attachment?.type).toBe('file')
    expect(byKey.amount?.value.startsWith('¥')).toBe(true)
    expect(byKey.amount?.value.replace(/[^\d.]/g, '')).toContain('1280.5')
    expect(byKey.__urgency?.label).not.toMatch(/Urgency/i)
    expect(byKey.__urgency?.value).not.toBe('URGENT')
    expect(byKey.__starterDepartmentId).toBeUndefined()
  })

  it('maps environment option labels and joins host tags', () => {
    const entries = parseFormEntries(
      JSON.stringify({
        env: 'PROD',
        hosts: ['prod-k8s-node-01', 'rds-mysql-core-ro'],
      }),
      {
        title: '特权账号申请',
        fields: [
          {
            key: 'env',
            label: '目标环境',
            type: 'environment',
            options: [
              { label: '生产环境 (PROD)', value: 'PROD' },
              { label: '预发布环境 (STAGING)', value: 'STAGING' },
            ],
          },
          { key: 'hosts', label: '目标主机', type: 'hosts' },
        ],
      }
    )
    const byKey = Object.fromEntries(entries.map((item) => [item.key, item]))
    expect(byKey.env?.value).toBe('生产环境 (PROD)')
    expect(byKey.hosts?.value).toBe('prod-k8s-node-01、rds-mysql-core-ro')
  })
})
