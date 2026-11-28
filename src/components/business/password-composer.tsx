import { useTranslation } from 'react-i18next'
import {
  generateStrongPassword,
  scorePassword,
  type PasswordStrength,
} from '@/lib/password'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { PasswordField } from '@/components/business/password-field'
import { MaterialIcon } from '@/components/business/material-icon'

const STRENGTH_LABEL: Record<PasswordStrength, string> = {
  0: 'users.strengthEmpty',
  1: 'users.strengthWeak',
  2: 'users.strengthFair',
  3: 'users.strengthGood',
  4: 'users.strengthStrong',
}

const STRENGTH_TONE: Record<PasswordStrength, string> = {
  0: 'bg-border',
  1: 'bg-status-destructive',
  2: 'bg-status-warning',
  3: 'bg-secondary',
  4: 'bg-status-success',
}

export function PasswordComposer({
  value,
  onChange,
  showGenerate = true,
  autoComplete = 'new-password',
}: {
  value: string
  onChange: (value: string) => void
  showGenerate?: boolean
  autoComplete?: string
}) {
  const { t } = useTranslation()
  const strength = scorePassword(value)

  return (
    <div className='flex flex-col gap-2'>
      <div className='flex items-start gap-2'>
        <div className='min-w-0 flex-1'>
          <PasswordField
            value={value}
            autoComplete={autoComplete}
            maxLength={128}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
        {showGenerate ? (
          <Button
            type='button'
            variant='outline'
            className='h-9 shrink-0'
            onClick={() => onChange(generateStrongPassword())}
          >
            <MaterialIcon name='autorenew' size={16} />
            {t('users.generatePassword')}
          </Button>
        ) : null}
      </div>
      <div className='flex flex-col gap-1.5'>
        <div className='grid grid-cols-4 gap-1'>
          {[1, 2, 3, 4].map((level) => (
            <span
              key={level}
              className={cn(
                'h-1.5 rounded-full transition-colors',
                strength >= level ? STRENGTH_TONE[strength] : 'bg-border'
              )}
            />
          ))}
        </div>
        <div className='flex items-center justify-between gap-2 font-label-sm'>
          <span
            className={cn(
              strength <= 1
                ? 'text-status-destructive'
                : strength === 2
                  ? 'text-status-warning'
                  : strength === 3
                    ? 'text-secondary'
                    : strength === 4
                      ? 'text-status-success'
                      : 'text-muted-foreground'
            )}
          >
            {t(STRENGTH_LABEL[strength])}
          </span>
          <span className='text-muted-foreground'>{t('users.passwordHint')}</span>
        </div>
        <ul className='grid gap-0.5 font-label-sm text-muted-foreground'>
          <Hint ok={value.length >= 8}>{t('users.ruleLength')}</Hint>
          <Hint ok={/[a-z]/.test(value) && /[A-Z]/.test(value)}>
            {t('users.ruleCase')}
          </Hint>
          <Hint ok={/\d/.test(value)}>{t('users.ruleDigit')}</Hint>
          <Hint ok={/[^A-Za-z0-9]/.test(value)}>{t('users.ruleSymbol')}</Hint>
        </ul>
      </div>
    </div>
  )
}

function Hint({ ok, children }: { ok: boolean; children: string }) {
  return (
    <li
      className={cn(
        'flex items-center gap-1.5',
        ok ? 'text-status-success' : 'text-muted-foreground'
      )}
    >
      <MaterialIcon name={ok ? 'check_circle' : 'radio_button_unchecked'} size={14} />
      {children}
    </li>
  )
}
