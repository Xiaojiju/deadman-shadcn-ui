import { cva } from 'class-variance-authority'

export const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.99]',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:opacity-90',
        brand: 'bg-primary text-primary-foreground hover:opacity-90',
        secondary:
          'bg-muted text-foreground hover:bg-accent',
        outline:
          'border border-border bg-background hover:bg-accent hover:text-accent-foreground',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        destructive:
          'bg-destructive text-destructive-foreground hover:opacity-90',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-[var(--density-control-h)] px-3',
        sm: 'h-[calc(var(--density-control-h)-0.25rem)] px-2.5 text-xs',
        lg: 'h-[calc(var(--density-control-h)+0.25rem)] px-4',
        icon: 'h-[calc(var(--density-control-h)-0.25rem)] w-[calc(var(--density-control-h)-0.25rem)]',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  }
)
