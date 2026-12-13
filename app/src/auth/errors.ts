// Firebase Authentication error codes -> message keys in the translations (auth.error.*).
// Wrong email and wrong password get the same message, and an unknown address in "forgot
// password" counts as sent, so the app never reveals which addresses exist (AC-012).

export type SignInError = 'wrongCredentials' | 'offline' | 'tooMany' | 'other'
export type ResetResult = 'sent' | 'invalidEmail' | 'offline' | 'tooMany' | 'other'

const code = (e: unknown) => (typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '')

export function signInError(e: unknown): SignInError {
  switch (code(e)) {
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
    case 'auth/user-disabled':
      return 'wrongCredentials'
    case 'auth/network-request-failed':
      return 'offline'
    case 'auth/too-many-requests':
      return 'tooMany'
    default:
      return 'other'
  }
}

/** Outcome of a password-reset request that failed with `e`. */
export function resetError(e: unknown): ResetResult {
  switch (code(e)) {
    case 'auth/user-not-found':
      return 'sent'
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'invalidEmail'
    case 'auth/network-request-failed':
      return 'offline'
    case 'auth/too-many-requests':
      return 'tooMany'
    default:
      return 'other'
  }
}

/** A plain shape check, so an obvious typo is caught before asking the server. */
export function looksLikeEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())
}
