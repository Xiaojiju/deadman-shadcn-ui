import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { signIn } from '@/api/auth'
import { Checkbox } from '@/components/ui/checkbox'
import { BrandMark } from '@/components/business/brand-mark'
import { MaterialIcon } from '@/components/business/material-icon'
import { GridBackdrop } from '@/components/layout/grid-backdrop'
import { useAppearance } from '@/components/providers/appearance-provider'

export function LoginPage() {
  const { t } = useTranslation()
  const { appearance, setLocale, setMode } = useAppearance()
  const [username, setUsername] = useState('superadmin')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const expired = new URLSearchParams(
    window.location.hash.split('?')[1] ?? ''
  ).has('next')

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(undefined)
    if (!username.trim() || !password) {
      setError(t('login.required'))
      return
    }
    setPending(true)
    try {
      const ok = await signIn(username.trim(), password)
      if (!ok) {
        setError(t('login.invalid'))
        return
      }
      if (remember) {
        localStorage.setItem('login.rememberDevice', '1')
      } else {
        localStorage.removeItem('login.rememberDevice')
      }
      const next =
        new URLSearchParams(window.location.hash.split('?')[1] ?? '').get(
          'next'
        ) ?? '/overview'
      window.location.replace(`#${next.startsWith('/') ? next : '/overview'}`)
    } catch {
      setError(t('login.serviceUnavailable'))
    } finally {
      setPending(false)
    }
  }

  const fieldClass =
    'block w-full rounded-lg border border-input bg-transparent py-2.5 pr-9 pl-9 font-mono text-sm text-foreground placeholder:text-muted-foreground transition-all focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none'

  return (
    <div className='relative flex min-h-screen flex-col justify-between overflow-x-hidden bg-background text-foreground antialiased selection:bg-primary/20 selection:text-foreground'>
      <GridBackdrop />

      <header className='relative z-10 flex items-center justify-between px-8 py-6 lg:px-16'>
        <div className='flex items-center gap-3'>
          <BrandMark className='h-10 w-10 rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/20' />
          <div>
            <div className='flex items-center gap-2'>
              <span className='text-lg font-bold tracking-tight text-foreground'>
                {t('brand')}
              </span>
              <span className='rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary'>
                V1.1-RELEASE
              </span>
            </div>
            <p className='text-xs text-muted-foreground'>
              {t('login.enterpriseBase')}
            </p>
          </div>
        </div>
        <div className='flex items-center gap-3'>
          <div className='hidden items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1.5 text-xs text-muted-foreground shadow-xs backdrop-blur-sm sm:flex'>
            <span className='h-2 w-2 animate-pulse rounded-full bg-emerald-500' />
            <span>AUTH_GATEWAY: ACTIVE</span>
            <span className='text-border'>|</span>
            <span className='font-mono text-muted-foreground'>
              TLS 1.3 / EAL4+ Verified
            </span>
          </div>
          <button
            type='button'
            className='inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground shadow-xs transition-all hover:bg-muted'
            onClick={() =>
              setLocale(appearance.locale === 'zh-CN' ? 'en' : 'zh-CN')
            }
          >
            <MaterialIcon name='translate' size={16} />
            {appearance.locale === 'zh-CN' ? '简体中文' : 'English'}
            <MaterialIcon
              name='expand_more'
              size={14}
              className='text-muted-foreground'
            />
          </button>
          <button
            type='button'
            className='inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-xs transition-all hover:bg-muted hover:text-foreground'
            onClick={() => setMode(appearance.mode === 'dark' ? 'light' : 'dark')}
            aria-label={
              appearance.mode === 'dark'
                ? t('header.themeLight')
                : t('header.themeDark')
            }
          >
            <MaterialIcon
              name={appearance.mode === 'dark' ? 'light_mode' : 'dark_mode'}
              size={18}
            />
          </button>
        </div>
      </header>

      <main className='relative z-10 mx-auto flex w-full max-w-[1200px] flex-1 items-center justify-center px-6 py-8'>
        <div className='grid w-full grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-16'>
          <section className='space-y-8 lg:col-span-7'>
            <div>
              <div className='mb-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold tracking-wide text-primary uppercase'>
                <MaterialIcon name='verified_user' size={16} />
                {t('login.runtimeBadge')}
              </div>
              <h1 className='text-4xl leading-tight font-extrabold tracking-tight text-foreground lg:text-5xl'>
                {t('login.headline')}
                <br />
                <span className='bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent'>
                  {t('login.headlineAccent')}
                </span>
              </h1>
              <p className='mt-4 max-w-xl text-base leading-relaxed text-muted-foreground'>
                {t('login.intro')}
              </p>
            </div>

            <div className='grid max-w-xl grid-cols-1 gap-4 sm:grid-cols-2'>
              <div className='rounded-xl border border-border bg-card/80 p-4 shadow-xs backdrop-blur-sm'>
                <div className='mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary'>
                  <MaterialIcon name='dashboard_customize' size={20} />
                </div>
                <h4 className='text-sm font-semibold text-foreground'>
                  {t('login.cardType')}
                </h4>
                <p className='mt-1 text-xs text-muted-foreground'>
                  {t('login.cardTypeHint')}
                </p>
              </div>
              <div className='rounded-xl border border-border bg-card/80 p-4 shadow-xs backdrop-blur-sm'>
                <div className='mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary'>
                  <MaterialIcon name='security' size={20} />
                </div>
                <h4 className='text-sm font-semibold text-foreground'>
                  {t('login.cardAuth')}
                </h4>
                <p className='mt-1 text-xs text-muted-foreground'>
                  {t('login.cardAuthHint')}
                </p>
              </div>
            </div>

            <div className='flex max-w-xl items-center gap-8 border-t border-border/60 pt-2'>
              <div>
                <div className='text-xs font-medium text-muted-foreground'>
                  UPTIME SLA
                </div>
                <div className='font-mono text-lg font-bold text-foreground'>
                  99.995%
                </div>
              </div>
              <div className='h-8 w-px bg-border' />
              <div>
                <div className='text-xs font-medium text-muted-foreground'>
                  SESSION RETENTION
                </div>
                <div className='font-mono text-lg font-bold text-foreground'>
                  7 Days Auto-Lock
                </div>
              </div>
              <div className='h-8 w-px bg-border' />
              <div>
                <div className='text-xs font-medium text-muted-foreground'>
                  SECURITY CIPHER
                </div>
                <div className='font-mono text-lg font-bold text-foreground'>
                  AES-256 GCM
                </div>
              </div>
            </div>
          </section>

          <section className='mx-auto w-full max-w-[450px] lg:col-span-5 lg:ml-auto'>
            <form
              onSubmit={onSubmit}
              className='relative rounded-2xl border border-border bg-card p-8 text-card-foreground shadow-xl shadow-black/5 dark:shadow-black/40 sm:p-9'
            >
              <div className='mb-7'>
                <div className='mb-2 flex items-center justify-between'>
                  <h2 className='text-2xl font-bold tracking-tight text-foreground'>
                    {t('login.title')}
                  </h2>
                  <div className='flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground'>
                    <MaterialIcon name='lock_open' size={20} />
                  </div>
                </div>
                <p className='text-xs text-muted-foreground'>
                  {t('login.subtitle')}
                </p>
              </div>

              {expired ? (
                <p className='mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200'>
                  {t('login.expired')}
                </p>
              ) : null}
              {error ? (
                <p className='mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300'>
                  {error}
                </p>
              ) : null}

              <div className='space-y-4'>
                <div className='flex flex-col gap-2'>
                  <div className='flex items-center justify-between'>
                    <label className='text-xs font-semibold text-foreground'>
                      {t('login.username')}{' '}
                      <span className='text-red-500'>*</span>
                    </label>
                    <span className='text-[11px] text-muted-foreground'>
                      {t('login.usernameHint')}
                    </span>
                  </div>
                  <div className='relative rounded-lg'>
                    <MaterialIcon
                      name='account_circle'
                      size={18}
                      className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground'
                    />
                    <input
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      autoComplete='username'
                      className={fieldClass}
                      placeholder={t('login.usernamePlaceholder')}
                    />
                    {username ? (
                      <button
                        type='button'
                        className='absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground'
                        onClick={() => setUsername('')}
                        aria-label='clear'
                      >
                        <MaterialIcon name='cancel' size={16} />
                      </button>
                    ) : null}
                  </div>
                  <p className='mt-1 flex items-center gap-1 text-[11px] text-muted-foreground'>
                    <MaterialIcon
                      name='info'
                      size={13}
                      className='text-primary'
                    />
                    {t('login.credentialHint')}
                  </p>
                </div>

                <div className='flex flex-col gap-2 pt-1'>
                  <div className='flex items-center justify-between'>
                    <label className='text-xs font-semibold text-foreground'>
                      {t('login.password')}{' '}
                      <span className='text-red-500'>*</span>
                    </label>
                    <span className='text-[11px] text-muted-foreground'>
                      {t('login.passwordRuleShort')}
                    </span>
                  </div>
                  <div className='relative rounded-lg'>
                    <MaterialIcon
                      name='key'
                      size={18}
                      className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground'
                    />
                    <input
                      type={visible ? 'text' : 'password'}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete='current-password'
                      className={fieldClass}
                      placeholder={t('login.passwordPlaceholder')}
                    />
                    <button
                      type='button'
                      className='absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground transition-colors hover:text-foreground'
                      onClick={() => setVisible((value) => !value)}
                      aria-label='toggle password'
                    >
                      <MaterialIcon
                        name={visible ? 'visibility_off' : 'visibility'}
                        size={18}
                      />
                    </button>
                  </div>
                  <p className='text-[11px] text-muted-foreground'>
                    {t('login.passwordCombo')}
                  </p>
                </div>
              </div>

              <div className='pt-2'>
                <label className='flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground select-none'>
                  <Checkbox
                    checked={remember}
                    onCheckedChange={(next) => setRemember(next === true)}
                  />
                  {t('login.rememberDevice')}
                </label>
              </div>

              <div className='mt-3 flex items-center gap-2 rounded-lg border border-border bg-muted/50 p-2.5 text-xs text-muted-foreground'>
                <MaterialIcon
                  name='support_agent'
                  size={16}
                  className='shrink-0 text-muted-foreground'
                />
                <span>{t('login.help')}</span>
              </div>

              <div className='pt-2'>
                <button
                  type='submit'
                  disabled={pending}
                  className='mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-60'
                >
                  {pending ? t('login.submitting') : t('login.submit')}
                  <MaterialIcon name='arrow_forward' size={18} />
                </button>
              </div>

              <div className='mt-3 flex items-center justify-between border-t border-border pt-3 text-[11px] text-muted-foreground'>
                <span className='inline-flex items-center gap-1.5'>
                  <MaterialIcon
                    name='check_circle'
                    size={14}
                    className='text-emerald-500'
                  />
                  {t('login.sslReady')}
                </span>
                <span className='inline-flex items-center gap-1'>
                  <MaterialIcon name='history_toggle_off' size={14} />
                  {t('login.sessionLock')}
                </span>
              </div>
              <p className='mt-2 text-center text-[11px] text-muted-foreground'>
                {t('login.lockHint')}
              </p>
            </form>
          </section>
        </div>
      </main>

      <footer className='relative z-10 border-t border-border/60 bg-card/50 px-8 py-5 backdrop-blur-xs lg:px-16'>
        <div className='mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-3 text-xs text-muted-foreground sm:flex-row'>
          <div>
            <span>
              © 2026 {t('login.headline')} · {t('login.rights')}
            </span>
            <span className='mx-2 text-border'>·</span>
            <span>{t('login.footer')}</span>
          </div>
          <div className='flex items-center gap-4 font-mono text-[11px] text-muted-foreground'>
            <span>NODE_ID: AP-EAST-CLUSTER-09</span>
            <span>COMPLIANCE: SOC2 TYPE II</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
