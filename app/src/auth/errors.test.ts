import { describe, expect, it } from 'vitest'
import { looksLikeEmail, resetError, signInError } from './errors'

const err = (code: string) => ({ code })

describe('sign-in errors', () => {
  it('wrong email and wrong password get the same message (AC-012)', () => {
    for (const c of ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email']) {
      expect(signInError(err(c)), c).toBe('wrongCredentials')
    }
  })

  it('offline, too many attempts, anything else', () => {
    expect(signInError(err('auth/network-request-failed'))).toBe('offline')
    expect(signInError(err('auth/too-many-requests'))).toBe('tooMany')
    expect(signInError(new Error('boom'))).toBe('other')
  })
})

describe('password reset', () => {
  it('an unknown address counts as sent, so addresses are not revealed (AC-012)', () => {
    expect(resetError(err('auth/user-not-found'))).toBe('sent')
  })

  it('bad address, offline, too many, anything else', () => {
    expect(resetError(err('auth/invalid-email'))).toBe('invalidEmail')
    expect(resetError(err('auth/network-request-failed'))).toBe('offline')
    expect(resetError(err('auth/too-many-requests'))).toBe('tooMany')
    expect(resetError(null)).toBe('other')
  })

  it('email shape check', () => {
    expect(looksLikeEmail(' name@gmail.com ')).toBe(true)
    expect(looksLikeEmail('name@gmail')).toBe(false)
    expect(looksLikeEmail('')).toBe(false)
  })
})
