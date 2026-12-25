import { useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/business/material-icon'
import {
  parseHostList,
  type ProcessFormOption,
} from '@/features/process/form-schema'

/**
 * 目标环境分段选择：圆点 + 文案的胶囊按钮。
 */
export function EnvironmentPills({
  options,
  value,
  disabled,
  onChange,
}: {
  options: ProcessFormOption[]
  value?: string
  disabled?: boolean
  onChange?: (next: string) => void
}) {
  if (options.length === 0) {
    return (
      <p className='font-label-sm text-foreground-muted-light'>未配置选项</p>
    )
  }
  return (
    <div className='flex flex-wrap gap-2.5'>
      {options.map((option) => {
        const active = value === option.value
        return (
          <button
            key={option.value}
            type='button'
            disabled={disabled}
            onClick={() => onChange?.(option.value)}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 font-label-sm transition-all',
              active
                ? 'border-secondary bg-secondary-fixed/50 text-secondary'
                : 'border-border-light bg-surface-light text-foreground-muted-light hover:bg-surface-muted-light',
              disabled && 'cursor-default'
            )}
          >
            <span
              className={cn(
                'size-2 rounded-full',
                active ? 'bg-secondary' : 'bg-outline-variant'
              )}
            />
            {option.label || option.value}
          </button>
        )
      })}
    </div>
  )
}

/**
 * 目标主机标签输入：回车或逗号添加，可逐项删除。
 */
export function HostTagInput({
  value,
  placeholder,
  disabled,
  onChange,
}: {
  value: unknown
  placeholder?: string
  disabled?: boolean
  onChange?: (next: string[]) => void
}) {
  const hosts = parseHostList(value)
  const [draft, setDraft] = useState('')

  function commit(raw: string) {
    const next = parseHostList([...hosts, ...raw.split(/[,，\s]+/)])
    setDraft('')
    if (next.join('\0') !== hosts.join('\0')) onChange?.(next)
  }

  function remove(host: string) {
    onChange?.(hosts.filter((item) => item !== host))
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      commit(draft)
      return
    }
    if (event.key === 'Backspace' && !draft && hosts.length > 0) {
      onChange?.(hosts.slice(0, -1))
    }
  }

  return (
    <div
      className={cn(
        'flex min-h-[38px] w-full flex-wrap items-center gap-1.5 rounded-lg border border-border-light bg-surface-light px-2.5 py-1.5',
        'focus-within:border-secondary focus-within:ring-1 focus-within:ring-secondary',
        disabled && 'bg-surface-muted-light/80'
      )}
    >
      {hosts.map((host) => (
        <span
          key={host}
          className='inline-flex items-center gap-1 rounded-md border border-border-light/80 bg-surface-subtle-light px-2 py-0.5 font-code-sm text-foreground-light'
        >
          <span>{host}</span>
          {disabled ? null : (
            <button
              type='button'
              className='text-foreground-muted-light hover:text-foreground-light'
              aria-label={`移除 ${host}`}
              onClick={() => remove(host)}
            >
              <MaterialIcon name='close' size={14} />
            </button>
          )}
        </span>
      ))}
      {disabled ? null : (
        <input
          value={draft}
          placeholder={placeholder}
          className='min-w-[140px] flex-1 border-0 bg-transparent p-0 font-body-sm text-foreground-light placeholder:text-foreground-muted-light focus:ring-0 focus:outline-none'
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => {
            if (draft.trim()) commit(draft)
          }}
        />
      )}
    </div>
  )
}
