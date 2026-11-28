import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'

export function PasswordField({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className='relative'>
      <Input
        {...props}
        type={visible ? 'text' : 'password'}
        className={cn('pr-10', className)}
        autoComplete={props.autoComplete}
      />
      <button
        type='button'
        className='absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground'
        onClick={() => setVisible((value) => !value)}
        tabIndex={-1}
      >
        {visible ? <EyeOff className='h-4 w-4' /> : <Eye className='h-4 w-4' />}
      </button>
    </div>
  )
}
