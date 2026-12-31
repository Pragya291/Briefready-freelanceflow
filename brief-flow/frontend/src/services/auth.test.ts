import { describe, expect, it } from 'vitest'
import { getAuthErrorMessage, validateAuthForm, type AuthFormValues } from './auth'

const validSignup: AuthFormValues = {
  name: 'Alex Creator',
  email: 'alex@example.com',
  password: 'StrongPass8',
  confirmPassword: 'StrongPass8',
}

describe('authentication form validation', () => {
  it('requires full name for signup', () => {
    expect(validateAuthForm('signUp', { ...validSignup, name: '  ' })).toBe('Enter your full name.')
  })

  it('rejects invalid email addresses', () => {
    expect(validateAuthForm('signUp', { ...validSignup, email: 'not-an-email' })).toBe('Enter a valid email address.')
  })

  it('requires passwords of at least eight characters for signup', () => {
    expect(validateAuthForm('signUp', { ...validSignup, password: 'short', confirmPassword: 'short' }))
      .toBe('Your password must be at least 8 characters.')
  })

  it('rejects mismatched signup passwords', () => {
    expect(validateAuthForm('signUp', { ...validSignup, confirmPassword: 'DifferentPass8' }))
      .toBe('Passwords do not match.')
  })

  it('requires email and password at sign-in', () => {
    expect(validateAuthForm('signIn', { ...validSignup, email: '', password: '' }))
      .toBe('Enter your email address.')
    expect(validateAuthForm('signIn', { ...validSignup, password: '' }))
      .toBe('Enter your password.')
  })

  it('normalizes common authentication errors for users', () => {
    expect(getAuthErrorMessage(new Error('Invalid login credentials'), 'Sign in failed.'))
      .toBe('Invalid email or password.')
    expect(getAuthErrorMessage(new Error('User already registered'), 'Sign up failed.'))
      .toBe('An account with this email already exists. Sign in instead.')
    expect(getAuthErrorMessage(new Error('Email not confirmed'), 'Sign in failed.'))
      .toBe('Confirm your email address before signing in. Check your inbox for the verification link.')
    expect(getAuthErrorMessage({ message: 'Too many requests' }, 'Sign in failed.'))
      .toBe('Too many attempts. Please wait a minute and try again.')
    expect(getAuthErrorMessage(new TypeError('Failed to fetch'), 'Sign in failed.'))
      .toBe('Unable to reach the authentication service. Check your connection and try again.')
  })
})
