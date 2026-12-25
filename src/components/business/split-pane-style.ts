import { cn } from '@/lib/utils'

/** 主内容左右布局：左侧宽度对齐「已办与归档」中的历史单据列表。 */
export const SPLIT_SIDE_WIDTH_CLASS = 'w-full shrink-0 lg:w-[330px]'

/** 列表行：选中时左侧主色条 + 浅底，未选中时悬停浅底。 */
export function splitListItemClass(active: boolean) {
  return cn(
    'w-full border-l-2 p-4 text-left transition-colors',
    active
      ? 'border-secondary bg-surface-subtle-light'
      : 'border-transparent bg-surface-light hover:bg-surface-muted-light'
  )
}
