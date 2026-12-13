import { signInWithEmailAndPassword } from 'firebase/auth'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { signInError } from '../auth/errors'
import { firebase } from '../firebase/config'
import { Wordmark } from '../layout/AppShell'

const Eye = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="M3 3l18 18" />}
  </svg>
)

/** SC-01 Sign in (REQ-012). */
export function SignIn() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (user) return <Navigate to={from} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!email.trim()) return setError(t('auth.error.emailMissing'))
    if (!password) return setError(t('auth.error.passwordMissing'))
    setBusy(true)
    setError(null)
    try {
      await signInWithEmailAndPassword(firebase().auth, email.trim(), password)
    } catch (err) {
      setError(t(`auth.error.${signInError(err)}`))
      setBusy(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <div className="auth-brand">
        <img src="/favicon.svg" alt="" width="64" height="64" />
        <h1>
          <Wordmark />
        </h1>
        <p className="muted">{t('app.tagline')}</p>
      </div>

      <label className="field">
        <span>{t('auth.email')}</span>
        <input
          type="email"
          name="email"
          autoComplete="username"
          dir="ltr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={error ? true : undefined}
        />
      </label>

      <div className="field">
        <label htmlFor="password">{t('auth.password')}</label>
        {/* The field is left to right in both languages, so its eye button is too. */}
        <div className="password" dir="ltr">
          <input
            id="password"
            type={show ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={error ? true : undefined}
          />
          <button
            type="button"
            className="icon-button"
            aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')}
            aria-pressed={show}
            onClick={() => setShow((s) => !s)}
          >
            <Eye off={show} />
          </button>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="button" disabled={busy} aria-busy={busy}>
        {busy ? t('auth.signingIn') : t('auth.signIn')}
      </button>
      <Link className="auth-link" to="/forgot-password" state={{ email: email.trim() }}>
        {t('screen.forgotPassword')}
      </Link>
    </form>
  )
}
