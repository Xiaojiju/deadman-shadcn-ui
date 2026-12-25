import type { Department, Profile, User } from '@/types/system'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { MaterialIcon } from '@/components/business/material-icon'
import { UserAssigneePicker } from '@/features/process/assignee-pickers'
import {
  EnvironmentPills,
  HostTagInput,
} from '@/features/process/form-choice-controls'
import {
  isSystemFieldType,
  type ProcessFormField,
} from '@/features/process/form-schema'

const START_CONTROL_CLASS = 'h-9 rounded-lg text-xs'

/** 发起表单渲染所需的组织与资料上下文。 */
type StartFormFieldContext = {
  profile?: Profile
  departments?: Department[]
  users?: User[]
}

/**
 * 按表单编排字段类型渲染可编辑控件。
 */
function StartFormFieldControl({
  field,
  value,
  onChange,
  context,
}: {
  field: ProcessFormField
  value: unknown
  onChange: (next: unknown) => void
  context?: StartFormFieldContext
}) {
  const { t } = useTranslation()
  const placeholder = field.placeholder || field.label
  const text = value == null ? '' : String(value)
  const profile = context?.profile
  const departments = context?.departments ?? []
  const users = context?.users ?? []

  if (field.type === 'system_starter') {
    const label =
      text ||
      [profile?.nickname, profile?.username || profile?.userCode]
        .filter(Boolean)
        .join(' · ') ||
      t('common.dash')
    return (
      <Input
        readOnly
        value={label}
        className={cn(
          START_CONTROL_CLASS,
          'bg-surface-muted-light/80 text-foreground-muted-light'
        )}
      />
    )
  }

  if (field.type === 'system_dept') {
    const memberships = membershipDepartments(profile)
    if (memberships.length === 0) {
      return (
        <Input
          readOnly
          value={t('process.startDeptEmpty')}
          className={cn(
            START_CONTROL_CLASS,
            'bg-surface-muted-light/80 text-foreground-muted-light'
          )}
        />
      )
    }
    if (memberships.length === 1) {
      return (
        <Input
          readOnly
          value={memberships[0]!.name}
          className={cn(START_CONTROL_CLASS, 'bg-surface-muted-light/80')}
        />
      )
    }
    return (
      <Select
        value={text || undefined}
        onValueChange={(next) => onChange(next ?? '')}
      >
        <SelectTrigger className='h-9 w-full rounded-lg text-xs'>
          <SelectValue placeholder={t('process.startDeptPick')} />
        </SelectTrigger>
        <SelectContent>
          {memberships.map((dept) => (
            <SelectItem key={dept.id} value={dept.id}>
              {dept.name}
              {dept.code ? ` · ${dept.code}` : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }

  if (field.type === 'system_biz_no') {
    return (
      <Input
        readOnly
        value={t('process.startBizNoHint')}
        className={cn(
          START_CONTROL_CLASS,
          'bg-surface-muted-light/80 text-foreground-muted-light'
        )}
      />
    )
  }

  if (field.type === 'system_biz_trigger') {
    return (
      <Input
        readOnly
        value={field.triggerEvent || t('process.startTriggerHint')}
        className={cn(
          START_CONTROL_CLASS,
          'bg-surface-muted-light/80 font-code-sm text-foreground-muted-light'
        )}
      />
    )
  }

  if (field.type === 'textarea') {
    return (
      <Textarea
        value={text}
        placeholder={placeholder}
        className='min-h-24 rounded-lg p-3 text-xs leading-relaxed'
        onChange={(event) => onChange(event.target.value)}
      />
    )
  }

  if (field.type === 'select') {
    const options = field.options ?? []
    return (
      <Select
        value={text || undefined}
        onValueChange={(v) => onChange(v ?? '')}
      >
        <SelectTrigger className='h-9 w-full rounded-lg text-xs'>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label || option.value}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }

  if (field.type === 'environment') {
    return (
      <EnvironmentPills
        options={field.options ?? []}
        value={text}
        onChange={(next) => onChange(next)}
      />
    )
  }

  if (field.type === 'hosts') {
    return (
      <HostTagInput
        value={value}
        placeholder={placeholder}
        onChange={(next) => onChange(next)}
      />
    )
  }

  if (field.type === 'radio') {
    const options = field.options ?? []
    return (
      <div className='flex flex-col gap-2'>
        {options.map((option) => (
          <label
            key={option.value}
            className='inline-flex cursor-pointer items-center gap-2 font-body-sm'
          >
            <input
              type='radio'
              className='size-3.5 accent-primary'
              name={field.key}
              checked={text === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label || option.value}
          </label>
        ))}
      </div>
    )
  }

  if (field.type === 'checkbox') {
    const options = field.options ?? []
    const selected = Array.isArray(value)
      ? value.map(String)
      : text
        ? text.split(',').filter(Boolean)
        : []
    return (
      <div className='flex flex-col gap-2'>
        {options.map((option) => {
          const checked = selected.includes(option.value)
          return (
            <label
              key={option.value}
              className='inline-flex cursor-pointer items-center gap-2 font-body-sm'
            >
              <Checkbox
                checked={checked}
                onCheckedChange={(state) => {
                  const next = new Set(selected)
                  if (state) next.add(option.value)
                  else next.delete(option.value)
                  onChange([...next])
                }}
              />
              {option.label || option.value}
            </label>
          )
        })}
      </div>
    )
  }

  if (field.type === 'datetime') {
    return (
      <Input
        type='datetime-local'
        value={text}
        className={START_CONTROL_CLASS}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  }

  if (field.type === 'daterange') {
    const [from = '', to = ''] = text.split(',')
    return (
      <div className='grid grid-cols-2 gap-2'>
        <Input
          type='date'
          value={from}
          className={START_CONTROL_CLASS}
          onChange={(event) => onChange(`${event.target.value},${to}`)}
        />
        <Input
          type='date'
          value={to}
          className={START_CONTROL_CLASS}
          onChange={(event) => onChange(`${from},${event.target.value}`)}
        />
      </div>
    )
  }

  if (field.type === 'file') {
    return (
      <label className='flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-outline-variant bg-surface-muted-light/60 p-5 transition-colors hover:border-secondary hover:bg-surface-muted-light'>
        <MaterialIcon
          name='cloud_upload'
          size={24}
          className='text-foreground-muted-light'
        />
        <p className='font-body-sm text-foreground-light'>
          {t('process.startFileHint')}
        </p>
        <p className='text-[12px] text-foreground-muted-light'>
          {t('process.startFileSpec')}
        </p>
        <input
          type='file'
          className='hidden'
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (!file) return
            onChange(file.name)
          }}
        />
        {text ? (
          <p className='mt-1 font-code-sm text-secondary'>{text}</p>
        ) : null}
      </label>
    )
  }

  if (field.type === 'department') {
    if (departments.length === 0) {
      return (
        <Input
          readOnly
          value={t('process.startDeptListEmpty')}
          className={cn(
            START_CONTROL_CLASS,
            'bg-surface-muted-light/80 text-foreground-muted-light'
          )}
        />
      )
    }
    return (
      <Select
        value={text || undefined}
        onValueChange={(next) => onChange(next ?? '')}
      >
        <SelectTrigger className='h-9 w-full rounded-lg text-xs'>
          <SelectValue
            placeholder={placeholder || t('process.startDeptPick')}
          />
        </SelectTrigger>
        <SelectContent>
          {departments.map((dept) => (
            <SelectItem key={dept.id} value={dept.id}>
              {dept.name}
              {dept.code ? ` · ${dept.code}` : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }

  if (field.type === 'user') {
    if (users.length === 0) {
      return (
        <Input
          readOnly
          value={t('process.startUserListEmpty')}
          className={cn(
            START_CONTROL_CLASS,
            'bg-surface-muted-light/80 text-foreground-muted-light'
          )}
        />
      )
    }
    return (
      <UserAssigneePicker
        users={users}
        departments={departments}
        value={text}
        placeholder={placeholder}
        onChange={(next) => onChange(next)}
      />
    )
  }

  return (
    <div className='relative'>
      {field.type === 'amount' ? (
        <span className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-body-md-medium text-foreground-muted-light'>
          ¥
        </span>
      ) : null}
      <Input
        type='text'
        inputMode={
          field.type === 'number' || field.type === 'amount'
            ? 'decimal'
            : undefined
        }
        value={text}
        placeholder={placeholder}
        className={cn(
          'h-9 rounded-lg text-xs',
          field.type === 'amount' && 'pl-7 font-code-sm'
        )}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

/**
 * 单个字段标签 + 控件布局。
 */
export function StartFormFieldRow({
  field,
  value,
  onChange,
  context,
}: {
  field: ProcessFormField
  value: unknown
  onChange: (next: unknown) => void
  context?: StartFormFieldContext
}) {
  const { t } = useTranslation()
  const system = isSystemFieldType(field.type)
  return (
    <div
      className={cn(field.width === 'half' ? 'sm:col-span-1' : 'sm:col-span-2')}
    >
      <label className='mb-1.5 block text-xs font-medium text-foreground-light'>
        {field.label}
        {(field.required && !system) || field.type === 'system_dept' ? (
          <span className='ml-0.5 text-status-destructive'>*</span>
        ) : null}
        {system ? (
          <span className='ml-1.5 rounded bg-secondary-fixed/40 px-1.5 py-0.5 text-[11px] font-medium text-secondary'>
            {t('copy.field.system')}
          </span>
        ) : null}
      </label>
      <StartFormFieldControl
        field={field}
        value={value}
        onChange={onChange}
        context={context}
      />
    </div>
  )
}

/** 当前用户可选择的所属部门（主部门优先）。 */
export function membershipDepartments(profile?: Profile) {
  if (!profile) return [] as NonNullable<Profile['departments']>
  const list = [...(profile.departments ?? [])]
  const primary = profile.primaryDepartment
  if (primary && !list.some((item) => item.id === primary.id)) {
    list.unshift(primary)
  } else if (primary) {
    list.sort((a, b) => {
      if (a.id === primary.id) return -1
      if (b.id === primary.id) return 1
      return 0
    })
  }
  return list
}
