export type ProcessTab = 'all' | 'todo' | 'urgent' | 'done' | 'start' | 'cc'

/** 审批意见快捷短语。 */
export const COMMENT_TEMPLATES = [
  '同意，请按申请开通。',
  '材料不足，请补充后重提。',
  '风险可控，附条件通过。',
] as const
