import { sendPasswordResetEmail } from 'firebase/auth'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { looksLikeEmail, resetError } from '../auth/errors'
import { firebase } from '../firebase/config'

const Mail = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3 7 9 6 9-6" />
  </svg>
)

const Back = () => (
  <svg className="flip-rtl" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
)

/** SC-02 Forgot password (REQ-012, AC-012). */
export function ForgotPassword() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const [email, setEmail] = useState((location.state as { email?: string } | null)?.email ?? '')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function send(e?: FormEvent) {
    e?.preventDefault()
    if (busy) return
    if (!looksLikeEmail(email)) return setError(t('auth.error.invalidEmail'))
    setBusy(true)
    setError(null)
    const auth = firebase().auth
    auth.languageCode = i18n.language // the reset email in the app's language
    try {
      await sendPasswordResetEmail(auth, email.trim())
      setSent(true)
    } catch (err) {
      const r = resetError(err)
      if (r === 'sent') setSent(true)
      else setError(t(`auth.error.${r}`))
    } finally {
      setBusy(false)
    }
  }

  const back = (
    <Link className="auth-back" to="/sign-in">
      <Back />
      {t('auth.backToSignIn')}
    </Link>
  )

  if (sent) {
    return (
      <div className="auth-form">
        {back}
        <div className="auth-sent">
          <span className="auth-icon">
            <Mail />
          </span>
          <h1>{t('auth.sentTitle')}</h1>
          <p className="muted" role="status">
            {t('auth.sentBody')}
          </p>
        </div>
        <Link className="button" to="/sign-in">
          {t('auth.backToSignIn')}
        </Link>
        <button type="button" className="auth-link" onClick={() => void send()} disabled={busy}>
          {t('auth.resend')}
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <form className="auth-form" onSubmit={send} noValidate>
      {back}
      <h1>{t('screen.forgotPassword')}</h1>
      <p className="muted">{t('auth.forgotIntro')}</p>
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
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button" disabled={busy} aria-busy={busy}>
        {busy ? t('auth.sending') : t('auth.sendLink')}
      </button>
    </form>
  )
}
