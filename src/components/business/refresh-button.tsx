import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { MaterialIcon } from '@/components/business/material-icon'
import { cn } from '@/lib/utils'

/**
 * 列表页统一刷新按钮，样式对齐「流程定义与模型列表」。
 */
export function RefreshButton({
  onClick,
  spinning,
  label,
  disabled,
}: {
  onClick: () => void
  spinning?: boolean
  label?: string
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const text = label ?? t('common.refresh')
  return (
    <Button
      type='button'
      variant='secondary'
      className='h-9 shadow-sm'
      disabled={disabled}
      onClick={onClick}
    >
      <MaterialIcon
        name='refresh'
        size={18}
        className={cn(spinning && 'animate-spin')}
      />
      {text}
    </Button>
  )
}
