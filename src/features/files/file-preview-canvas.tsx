import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import * as XLSX from 'xlsx'
import { filesApi } from '@/api/files'
import { cn } from '@/lib/utils'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import {
  resolvePreviewKind,
  type PreviewKind,
} from '@/features/files/file-preview-kind'

type SheetPreview = {
  name: string
  rows: string[][]
}

/**
 * 按文件格式渲染预览画布：
 * - pdf：浏览器原生 PDF 查看器（iframe）
 * - image：图片
 * - docx：mammoth 转 HTML
 * - spreadsheet：SheetJS 表格
 * - unsupported：压缩包等不可预览
 */
export function FilePreviewCanvas({
  fileId,
  filename,
  zoom,
  watermark,
  watermarkText,
}: {
  fileId: string
  filename: string
  zoom: number
  watermark: boolean
  watermarkText: string
}) {
  const { t } = useTranslation()
  const kind = resolvePreviewKind(filename)
  const [sheetIndex, setSheetIndex] = useState(0)

  const blobQuery = useQuery({
    queryKey: ['files', 'preview-blob', fileId, kind],
    enabled: kind !== 'unsupported',
    queryFn: () => filesApi.fetchBlob(fileId),
    staleTime: 60_000,
    retry: 1,
  })

  const objectUrl = useMemo(() => {
    if (!blobQuery.data) return null
    return URL.createObjectURL(blobQuery.data)
  }, [blobQuery.data])

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [objectUrl])

  const docxQuery = useQuery({
    queryKey: ['files', 'preview-docx', fileId],
    enabled: kind === 'docx' && Boolean(blobQuery.data),
    queryFn: async () => {
      const mammoth = await import('mammoth')
      const buffer = await blobQuery.data!.arrayBuffer()
      const result = await mammoth.convertToHtml({ arrayBuffer: buffer })
      return result.value
    },
  })

  const sheetQuery = useQuery({
    queryKey: ['files', 'preview-sheet', fileId],
    enabled: kind === 'spreadsheet' && Boolean(blobQuery.data),
    queryFn: async () => {
      const buffer = await blobQuery.data!.arrayBuffer()
      const workbook = XLSX.read(buffer, { type: 'array' })
      return workbook.SheetNames.map((name) => {
        const sheet = workbook.Sheets[name]
        const rows = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(
          sheet,
          {
            header: 1,
            defval: '',
            raw: false,
          }
        ) as (string | number | boolean | null)[][]
        return {
          name,
          rows: rows
            .slice(0, 200)
            .map((row) => row.map((cell) => String(cell ?? ''))),
        } satisfies SheetPreview
      })
    },
  })

  if (kind === 'unsupported') {
    return (
      <UnsupportedPane
        icon='folder_zip'
        title={t('files.previewUnsupportedTitle')}
        description={t('files.previewUnsupportedHint')}
      />
    )
  }

  if (blobQuery.isPending) {
    return (
      <LoadingPane label={t('files.previewLoading')} />
    )
  }

  if (blobQuery.isError || !blobQuery.data || !objectUrl) {
    return (
      <UnsupportedPane
        icon='error'
        title={t('files.previewLoadFailed')}
        description={
          blobQuery.error instanceof Error
            ? blobQuery.error.message
            : t('common.error')
        }
      />
    )
  }

  const scaleStyle = {
    transform: `scale(${zoom / 100})`,
    transformOrigin: 'top center' as const,
  }

  return (
    <div className='relative w-full'>
      {kind === 'pdf' ? (
        <div
          className='relative mx-auto w-full max-w-[760px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-md'
          style={scaleStyle}
        >
          <WatermarkLayer show={watermark} text={watermarkText} />
          <iframe
            title={filename}
            src={`${objectUrl}#toolbar=0`}
            className='h-[min(70vh,720px)] w-full bg-white'
          />
        </div>
      ) : null}

      {kind === 'image' ? (
        <div
          className='relative mx-auto w-full max-w-[760px] overflow-hidden rounded-lg border border-slate-200 bg-white p-4 shadow-md'
          style={scaleStyle}
        >
          <WatermarkLayer show={watermark} text={watermarkText} />
          <img
            src={objectUrl}
            alt={filename}
            className='mx-auto max-h-[min(70vh,720px)] max-w-full object-contain'
            draggable
          />
        </div>
      ) : null}

      {kind === 'docx' ? (
        <div
          className='relative mx-auto w-full max-w-[760px] overflow-hidden rounded-lg border border-slate-200 bg-white p-8 shadow-md'
          style={scaleStyle}
        >
          <WatermarkLayer show={watermark} text={watermarkText} />
          {docxQuery.isPending ? (
            <LoadingPane label={t('files.previewParsingDocx')} compact />
          ) : docxQuery.isError ? (
            <p className='font-body-sm text-status-destructive'>
              {docxQuery.error instanceof Error
                ? docxQuery.error.message
                : t('files.previewLoadFailed')}
            </p>
          ) : (
            <div
              className={cn(
                'file-docx-preview relative text-[13px] leading-relaxed text-slate-700',
                '[&_h1]:mb-3 [&_h1]:text-[20px] [&_h1]:font-semibold [&_h1]:text-slate-900',
                '[&_h2]:mb-2 [&_h2]:text-[16px] [&_h2]:font-semibold [&_h2]:text-slate-900',
                '[&_h3]:mb-2 [&_h3]:text-[14px] [&_h3]:font-semibold [&_h3]:text-slate-800',
                '[&_p]:mb-2 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-5',
                '[&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5',
                '[&_a]:text-secondary [&_a]:underline',
                '[&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_table]:text-[12px]',
                '[&_td]:border [&_td]:border-slate-200 [&_td]:px-2 [&_td]:py-1',
                '[&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-2 [&_th]:py-1'
              )}
              dangerouslySetInnerHTML={{ __html: docxQuery.data || '' }}
            />
          )}
        </div>
      ) : null}

      {kind === 'spreadsheet' ? (
        <SpreadsheetPane
          loading={sheetQuery.isPending}
          error={
            sheetQuery.error instanceof Error
              ? sheetQuery.error.message
              : sheetQuery.isError
                ? t('files.previewLoadFailed')
                : null
          }
          sheets={sheetQuery.data ?? []}
          sheetIndex={sheetIndex}
          onSheetIndex={setSheetIndex}
          zoom={zoom}
          watermark={watermark}
          watermarkText={watermarkText}
        />
      ) : null}
    </div>
  )
}

function SpreadsheetPane({
  loading,
  error,
  sheets,
  sheetIndex,
  onSheetIndex,
  zoom,
  watermark,
  watermarkText,
}: {
  loading: boolean
  error: string | null
  sheets: SheetPreview[]
  sheetIndex: number
  onSheetIndex: (index: number) => void
  zoom: number
  watermark: boolean
  watermarkText: string
}) {
  const { t } = useTranslation()
  const active = sheets[sheetIndex] ?? sheets[0]

  if (loading) {
    return <LoadingPane label={t('files.previewParsingSheet')} />
  }
  if (error) {
    return (
      <UnsupportedPane
        icon='error'
        title={t('files.previewLoadFailed')}
        description={error}
      />
    )
  }
  if (!active) {
    return (
      <UnsupportedPane
        icon='table_chart'
        title={t('files.previewEmptySheet')}
        description={t('files.previewEmptySheetHint')}
      />
    )
  }

  return (
    <div
      className='relative mx-auto w-full max-w-[900px] overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-md'
      style={{
        transform: `scale(${zoom / 100})`,
        transformOrigin: 'top center',
      }}
    >
      <WatermarkLayer show={watermark} text={watermarkText} />
      {sheets.length > 1 ? (
        <div className='flex flex-wrap gap-1 border-b border-border bg-muted/50 px-3 py-2'>
          {sheets.map((sheet, index) => (
            <button
              key={sheet.name}
              type='button'
              onClick={() => onSheetIndex(index)}
              className={cn(
                'rounded-md px-2.5 py-1 font-label-sm transition-colors',
                index === sheetIndex
                  ? 'bg-background text-primary shadow-xs'
                  : 'text-muted-foreground hover:bg-background/80 hover:text-foreground'
              )}
            >
              {sheet.name}
            </button>
          ))}
        </div>
      ) : null}
      <div className='max-h-[min(70vh,720px)] overflow-auto'>
        <table className='w-full border-collapse text-left text-[12px]'>
          <tbody>
            {active.rows.map((row, rowIndex) => (
              <tr
                key={`r-${rowIndex}`}
                className={cn(
                  'border-b border-border/60',
                  rowIndex === 0 && 'bg-muted/60 font-medium text-foreground'
                )}
              >
                {row.map((cell, cellIndex) => (
                  <td
                    key={`c-${rowIndex}-${cellIndex}`}
                    className='max-w-[240px] truncate border-r border-border/60 px-3 py-2 text-foreground last:border-r-0'
                    title={cell}
                  >
                    {cell || ' '}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className='border-t border-border bg-muted/50 px-3 py-2 font-label-sm text-muted-foreground'>
        {t('files.previewSheetLimit', {
          rows: active.rows.length,
          sheet: active.name,
        })}
      </div>
    </div>
  )
}

/**
 * 网页预览覆盖水印：仅叠在浏览画布上，不写入原始文件。
 * 斜向平铺 + 明暗交替，覆盖 PDF/图片/文档可视区域。
 */
function WatermarkLayer({ show, text }: { show: boolean; text: string }) {
  if (!show) return null
  const tiles = Array.from({ length: 36 }, (_, index) => index)
  return (
    <div
      aria-hidden
      className='pointer-events-none absolute inset-0 z-20 overflow-hidden select-none'
    >
      <div className='absolute top-1/2 left-1/2 flex w-[180%] -translate-x-1/2 -translate-y-1/2 -rotate-[28deg] flex-wrap content-center justify-center gap-x-10 gap-y-14'>
        {tiles.map((index) => (
          <span
            key={index}
            className={cn(
              'whitespace-nowrap font-label-sm text-[13px] font-semibold tracking-wider',
              index % 2 === 0
                ? 'text-foreground/25'
                : 'text-foreground/12'
            )}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}

function LoadingPane({
  label,
  compact,
}: {
  label: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 text-muted-foreground',
        compact ? 'py-10' : 'min-h-[320px]'
      )}
    >
      <MaterialIcon name='progress_activity' size={28} className='animate-spin' />
      <span className='font-body-sm'>{label}</span>
    </div>
  )
}

function UnsupportedPane({
  icon,
  title,
  description,
}: {
  icon: string
  title: string
  description: string
}) {
  return (
    <div className='mx-auto w-full max-w-[520px] rounded-lg border border-border bg-card p-6 text-card-foreground shadow-md'>
      <EmptyPanel icon={icon} title={title} description={description} />
    </div>
  )
}

export type { PreviewKind }
