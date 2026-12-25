import { useTranslation } from 'react-i18next'
import type { FlowStartDraft } from '@/api/process'
import { formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { MaterialIcon } from '@/components/business/material-icon'

/**
 * 删除申请草稿确认模态。
 */
export function StartDraftDeleteDialog({
  draft,
  pending,
  onClose,
  onConfirm,
}: {
  draft: FlowStartDraft | null
  pending?: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const { t, i18n } = useTranslation()
  if (!draft) return null
  const title = draft.title?.trim() || t('process.draftsUntitled')
  const method =
    draft.saveMethod === 'MANUAL'
      ? t('process.draftsMethodManual')
      : t('process.draftsMethodAuto')
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('process.draftsDeleteTitle')}
      description={t('process.draftsDeleteHint')}
      className='max-w-[460px] rounded-2xl'
      headerClassName='px-6 pt-6 pb-4'
      bodyClassName='px-6 pb-5'
      footerClassName='bg-surface-muted-light px-6 py-4'
      leading={
        <div className='flex items-center justify-center rounded-xl bg-status-destructive-bg-light p-2.5 text-status-destructive'>
          <MaterialIcon name='warning' size={22} />
        </div>
      }
      footer={
        <>
          <Button variant='outline' onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            className='bg-status-destructive text-white hover:bg-status-destructive/90'
            disabled={pending}
            onClick={onConfirm}
          >
            {t('process.draftsDeleteConfirm')}
          </Button>
        </>
      }
    >
      <div className='flex flex-col gap-4'>
        <div className='flex flex-col gap-2 rounded-xl border border-border-light bg-surface-muted-light p-3.5'>
          <div className='text-[14px] font-semibold leading-5 text-foreground-light'>
            {title}
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='inline-flex items-center rounded-md border border-border-light bg-surface-light px-2 py-0.5 text-[12px] font-medium text-foreground-light'>
              {draft.defTitle || draft.defKey}
              {draft.defVersion != null ? ` v${draft.defVersion}` : ''}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-medium ${
                draft.saveMethod === 'MANUAL'
                  ? 'bg-surface-subtle-light text-foreground-muted-light'
                  : 'bg-status-warning-bg-light text-status-warning'
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  draft.saveMethod === 'MANUAL'
                    ? 'bg-status-success'
                    : 'bg-status-warning'
                }`}
              />
              {method}
            </span>
          </div>
          <div className='pt-0.5 text-[12px] leading-4 text-foreground-muted-light'>
            {t('process.draftsProgress', {
              filled: draft.filledCount ?? 0,
              total: draft.totalCount ?? 0,
            })}
            {' · '}
            {t('process.draftsAttachments', {
              count: draft.attachmentCount ?? 0,
            })}
            {' · '}
            {t('process.draftsLastSaved', {
              time: formatDateTime(draft.updateTime ?? undefined, i18n.language),
            })}
          </div>
        </div>
        <p className='text-[13px] leading-relaxed text-foreground-muted-light'>
          {t('process.draftsDeleteBody')}
        </p>
      </div>
    </Dialog>
  )
}
