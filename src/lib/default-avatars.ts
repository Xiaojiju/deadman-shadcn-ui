/** 创建/编辑用户可选的默认头像（public/avatars） */
export const DEFAULT_AVATARS: string[] = Array.from(
  { length: 12 },
  (_, index) => `/avatars/default-${String(index + 1).padStart(2, '0')}.jpg`
)
