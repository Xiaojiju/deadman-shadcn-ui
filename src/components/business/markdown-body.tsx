import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'

/** 站内信正文 Markdown 渲染（GFM：表格 / 列表 / 引用等） */
export function MarkdownBody({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  const source = content?.trim()
  if (!source) {
    return (
      <p className='text-sm text-muted-foreground'>—</p>
    )
  }

  return (
    <div
      className={cn(
        'markdown-body max-w-none text-sm leading-relaxed text-on-surface-variant',
        '[&>*:first-child]:mt-0 [&>*:last-child]:mb-0',
        '[&_h1]:mb-3 [&_h1]:mt-5 [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:text-on-surface',
        '[&_h2]:mb-2.5 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-on-surface',
        '[&_h3]:mb-2 [&_h3]:mt-3.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-on-surface',
        '[&_h4]:mb-1.5 [&_h4]:mt-3 [&_h4]:text-sm [&_h4]:font-semibold [&_h4]:text-on-surface',
        '[&_p]:my-2.5 [&_p]:whitespace-pre-wrap',
        '[&_ul]:my-2.5 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5',
        '[&_ol]:my-2.5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5',
        '[&_li]:leading-relaxed',
        '[&_blockquote]:my-3 [&_blockquote]:rounded-r-lg [&_blockquote]:border-l-4 [&_blockquote]:border-status-warning [&_blockquote]:bg-status-warning/10 [&_blockquote]:px-3 [&_blockquote]:py-2 [&_blockquote]:text-on-surface-variant',
        '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[12px]',
        '[&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3',
        '[&_pre_code]:bg-transparent [&_pre_code]:p-0',
        '[&_a]:text-secondary [&_a]:underline-offset-2 hover:[&_a]:underline',
        '[&_hr]:my-4 [&_hr]:border-border',
        '[&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-sm',
        '[&_th]:border [&_th]:border-border [&_th]:bg-muted/60 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:font-medium [&_th]:text-on-surface',
        '[&_td]:border [&_td]:border-border [&_td]:px-2.5 [&_td]:py-1.5',
        '[&_img]:my-3 [&_img]:block [&_img]:h-auto [&_img]:max-h-[480px] [&_img]:w-auto [&_img]:max-w-full [&_img]:rounded-lg [&_img]:border [&_img]:border-border [&_img]:object-contain',
        '[&_strong]:font-semibold [&_strong]:text-on-surface',
        className
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{source}</ReactMarkdown>
    </div>
  )
}
