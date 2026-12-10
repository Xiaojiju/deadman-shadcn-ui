import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useInboxAlerts } from '@/hooks/use-inbox-alerts'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { MaterialIcon } from '@/components/business/material-icon'
import { useAppearance } from '@/components/providers/appearance-context'

export function NotificationsSettingsPage() {
  const { t } = useTranslation()
  const { prefs, setPrefs, resetPrefs } = useAppearance()
  const { unread, rawUnread } = useInboxAlerts()

  const prompts = [
    {
      key: 'toast' as const,
      icon: 'ad_units',
      label: 'settings.prefToastDesign',
      hint: 'settings.prefToastHintDesign',
      recommended: true,
    },
    {
      key: 'sound' as const,
      icon: 'volume_up',
      label: 'settings.prefSoundDesign',
      hint: 'settings.prefSoundHintDesign',
      recommended: false,
    },
    {
      key: 'badge' as const,
      icon: 'counter_3',
      label: 'settings.prefBadgeDesign',
      hint: 'settings.prefBadgeHintDesign',
      recommended: false,
    },
  ]

  const channels = [
    {
      key: 'org' as const,
      icon: 'badge',
      label: 'settings.prefOrgDesign',
      hint: 'settings.prefOrgHintDesign',
    },
    {
      key: 'workflow' as const,
      icon: 'checklist',
      label: 'settings.prefWorkflowDesign',
      hint: 'settings.prefWorkflowHintDesign',
    },
  ]

  return (
    <div className='flex w-full flex-col gap-space-lg'>
      <div className='relative overflow-hidden rounded-xl bg-surface-container-lowest p-space-lg shadow-sm'>
        <div className='flex flex-col justify-between gap-space-md sm:flex-row sm:items-start'>
          <div className='space-y-1'>
            <div className='flex flex-wrap items-center gap-2'>
              <span className='rounded-full bg-status-destructive/10 px-2 py-0.5 font-label-sm text-status-destructive'>
                {t('settings.unreadCount', { count: rawUnread })}
              </span>
              <span className='font-label-sm text-foreground-muted-light'>
                {t('settings.inboxTotal', {
                  count: Math.max(rawUnread, unread),
                })}
              </span>
            </div>
            <h2 className='font-headline-md text-on-surface'>
              {t('settings.notificationsTitle')}
            </h2>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('settings.notificationsDescDesign')}
            </p>
          </div>
          <Link
            to='/messages/inbox'
            className='inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-surface-subtle-light px-space-md py-2 font-body-md-medium text-on-surface transition-colors hover:bg-surface-container'
          >
            <span>{t('settings.openInbox')}</span>
            <MaterialIcon name='arrow_forward' size={16} />
          </Link>
        </div>
      </div>

      <div className='space-y-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-sm'>
        <div className='flex items-center justify-between pb-space-xs'>
          <div>
            <h3 className='font-headline-sm text-on-surface'>
              {t('settings.inAppPrompts')}
            </h3>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('settings.inAppPromptsHint')}
            </p>
          </div>
          <MaterialIcon
            name='monitor_heart'
            size={20}
            className='text-foreground-muted-light'
          />
        </div>
        <div className='space-y-space-md pt-space-xs'>
          {prompts.map((item) => (
            <div
              key={item.key}
              className='flex items-start justify-between gap-space-md rounded-lg bg-surface-muted-light p-space-md transition-colors hover:bg-surface-subtle-light'
            >
              <div className='flex items-start gap-space-md'>
                <div className='mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-container text-secondary'>
                  <MaterialIcon name={item.icon} size={20} />
                </div>
                <div className='space-y-0.5'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='font-body-md-medium text-on-surface'>
                      {t(item.label)}
                    </span>
                    {item.recommended ? (
                      <span className='rounded bg-surface-container px-1.5 py-0.5 font-code-sm text-foreground-muted-light'>
                        {t('settings.recommended')}
                      </span>
                    ) : null}
                    {item.key === 'badge' ? (
                      <span className='rounded bg-status-destructive/10 px-1.5 py-0.5 font-label-sm text-status-destructive'>
                        {t('settings.badgeSample', {
                          count: unread > 0 ? unread : 3,
                        })}
                      </span>
                    ) : null}
                  </div>
                  <p className='font-body-sm leading-relaxed text-foreground-muted-light'>
                    {t(item.hint)}
                  </p>
                </div>
              </div>
              <Switch
                checked={prefs[item.key]}
                onCheckedChange={(value) => {
                  setPrefs({ ...prefs, [item.key]: value })
                  if (item.key === 'sound' && value) {
                    toast.message(t('settings.soundTestHint'))
                  }
                  if (item.key === 'toast' && value) {
                    toast.success(t('settings.toastEnabledHint'))
                  }
                }}
              />
            </div>
          ))}
        </div>
      </div>

      <div className='space-y-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-sm'>
        <div className='flex items-center justify-between'>
          <div>
            <h3 className='font-headline-sm text-on-surface'>
              {t('settings.categoryChannels')}
            </h3>
            <p className='font-body-sm text-foreground-muted-light'>
              {t('settings.categoryChannelsHint')}
            </p>
          </div>
          <span className='font-label-sm text-foreground-muted-light'>
            {t('settings.channelCount', { count: 3 })}
          </span>
        </div>

        <div className='space-y-space-md'>
          <div className='flex items-start justify-between gap-space-md rounded-lg bg-surface-muted-light p-space-md'>
            <div className='flex items-start gap-space-md'>
              <div className='mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-container text-secondary'>
                <MaterialIcon name='security' size={20} />
              </div>
              <div>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='font-body-md-medium text-on-surface'>
                    {t('settings.prefSystem')}
                  </span>
                  <span className='rounded bg-surface-container-high px-1.5 py-0.5 font-label-sm text-on-surface-variant'>
                    {t('settings.forcedSystem')}
                  </span>
                </div>
                <p className='mt-0.5 font-body-sm text-foreground-muted-light'>
                  {t('settings.prefSystemHintDesign')}
                </p>
              </div>
            </div>
            <div className='flex flex-col items-end gap-1'>
              <span className='hidden font-code-sm text-foreground-muted-light sm:inline'>
                {t('settings.forcedOn')}
              </span>
              <Switch checked disabled onCheckedChange={() => undefined} />
            </div>
          </div>

          {channels.map((item) => (
            <div
              key={item.key}
              className='flex items-start justify-between gap-space-md rounded-lg bg-surface-muted-light p-space-md transition-colors hover:bg-surface-subtle-light'
            >
              <div className='flex items-start gap-space-md'>
                <div className='mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-container text-secondary'>
                  <MaterialIcon name={item.icon} size={20} />
                </div>
                <div>
                  <div className='font-body-md-medium text-on-surface'>
                    {t(item.label)}
                  </div>
                  <p className='mt-0.5 font-body-sm text-foreground-muted-light'>
                    {t(item.hint)}
                  </p>
                </div>
              </div>
              <Switch
                checked={prefs[item.key]}
                onCheckedChange={(value) =>
                  setPrefs({ ...prefs, [item.key]: value })
                }
              />
            </div>
          ))}
        </div>
      </div>

      <div className='space-y-space-md rounded-xl bg-secondary-fixed/40 p-space-lg'>
        <div className='flex items-center gap-2'>
          <MaterialIcon name='info' size={18} className='text-secondary' />
          <h3 className='font-headline-sm text-on-surface'>
            {t('settings.notifyBoundary')}
          </h3>
        </div>
        <ol className='space-y-3'>
          {(
            [
              [
                'settings.notifyBoundaryClient',
                'settings.notifyBoundary1Design',
              ],
              [
                'settings.notifyBoundaryLifecycle',
                'settings.notifyBoundary2Design',
              ],
              [
                'settings.notifyBoundaryOutbound',
                'settings.notifyBoundary3Design',
              ],
            ] as const
          ).map(([title, body], index) => (
            <li
              key={title}
              className='flex gap-3 font-body-sm text-on-surface-variant'
            >
              <span className='flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary-fixed font-label-sm text-on-secondary-fixed'>
                {index + 1}
              </span>
              <span>
                <strong className='font-body-md-medium text-on-surface'>
                  {t(title)}
                </strong>{' '}
                {t(body)}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className='flex flex-wrap items-center justify-between gap-3'>
        <p className='inline-flex items-center gap-1.5 font-body-sm text-status-success'>
          <MaterialIcon name='check_circle' size={16} />
          {t('settings.notifySavedHint')}
        </p>
        <Button variant='outline' onClick={resetPrefs} className='gap-1.5'>
          <MaterialIcon name='restart_alt' size={16} />
          {t('settings.notifyRestore')}
        </Button>
      </div>
    </div>
  )
}
