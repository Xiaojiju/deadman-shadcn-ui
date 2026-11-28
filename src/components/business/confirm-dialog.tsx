import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'

export function ConfirmDialog({
  open,
  title,
  description,
  pending,
  destructive,
  onClose,
  onConfirm,
}: {
  open: boolean
  title: string
  description?: string
  pending?: boolean
  destructive?: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant='outline' onClick={onClose} disabled={pending}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'brand'}
            isLoading={pending}
            onClick={onConfirm}
          >
            {t('common.confirm')}
          </Button>
        </>
      }
    >
      {null}
    </Dialog>
  )
}
