import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { ProcessFormField } from '@/features/process/form-schema'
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

/** 是否为只读系统字段类型。 */
export function isSystemFieldType(type: ProcessFormField['type']) {
  return (
    type === 'system_starter' ||
    type === 'system_dept' ||
    type === 'system_biz_no' ||
    type === 'system_biz_trigger'
  )
}

/**
 * 按表单编排字段类型渲染可编辑控件。
 */
export function StartFormFieldControl({
  field,
  value,
  onChange,
}: {
  field: ProcessFormField
  value: unknown
  onChange: (next: unknown) => void
}) {
  const { t } = useTranslation()
  const placeholder = field.placeholder || field.label
  const text = value == null ? '' : String(value)

  if (field.type === 'textarea') {
    return (
      <Textarea
        value={text}
        placeholder={placeholder}
        className='min-h-24'
        onChange={(event) => onChange(event.target.value)}
      />
    )
  }

  if (field.type === 'select') {
    const options = field.options ?? []
    return (
      <Select value={text || undefined} onValueChange={(v) => onChange(v ?? '')}>
        <SelectTrigger className='w-full'>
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
          onChange={(event) => onChange(`${event.target.value},${to}`)}
        />
        <Input
          type='date'
          value={to}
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

  if (field.type === 'department' || field.type === 'user') {
    return (
      <Input
        value={text}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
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
        type={field.type === 'number' || field.type === 'amount' ? 'text' : 'text'}
        inputMode={
          field.type === 'number' || field.type === 'amount' ? 'decimal' : undefined
        }
        value={text}
        placeholder={placeholder}
        className={cn(field.type === 'amount' && 'pl-7 font-code-sm')}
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
}: {
  field: ProcessFormField
  value: unknown
  onChange: (next: unknown) => void
}) {
  return (
    <div className={cn(field.width === 'half' ? 'sm:col-span-1' : 'sm:col-span-2')}>
      <label className='mb-1.5 block font-label-md text-foreground-light'>
        {field.label}
        {field.required ? (
          <span className='ml-0.5 text-status-destructive'>*</span>
        ) : null}
      </label>
      <StartFormFieldControl field={field} value={value} onChange={onChange} />
    </div>
  )
}
