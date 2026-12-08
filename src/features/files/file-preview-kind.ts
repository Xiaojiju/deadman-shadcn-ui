/** 预览器支持的渲染类型。 */
export type PreviewKind =
  | 'pdf'
  | 'image'
  | 'docx'
  | 'spreadsheet'
  | 'unsupported'

const IMAGE_EXT = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'bmp',
  'svg',
])

const SPREADSHEET_EXT = new Set(['xlsx', 'xls', 'csv'])

const ARCHIVE_EXT = new Set([
  'zip',
  'rar',
  '7z',
  'tar',
  'gz',
  'tgz',
  'bz2',
])

/**
 * 根据文件名推断预览类型。
 * 支持 pdf / 常见图片 / docx / xlsx·xls·csv；压缩包等返回 unsupported。
 */
export function resolvePreviewKind(filename: string): PreviewKind {
  const ext = filename.includes('.')
    ? filename.slice(filename.lastIndexOf('.') + 1).toLowerCase()
    : ''
  if (ext === 'pdf') return 'pdf'
  // mammoth 仅支持 OOXML docx，旧版 .doc 不在预览范围
  if (ext === 'docx') return 'docx'
  if (SPREADSHEET_EXT.has(ext)) return 'spreadsheet'
  if (IMAGE_EXT.has(ext)) return 'image'
  if (ARCHIVE_EXT.has(ext)) return 'unsupported'
  return 'unsupported'
}

/** 列表是否允许打开预览入口。 */
export function canPreviewFilename(filename: string) {
  return resolvePreviewKind(filename) !== 'unsupported'
}
